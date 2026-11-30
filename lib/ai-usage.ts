import { AsyncLocalStorage } from "node:async_hooks";
import type OpenAI from "openai";
import type { ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import { ANALYSIS_MODEL, SORT_MODEL, DEFAULT_EFFORT } from "./models";
export interface AiUsage {
  stage: string;
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  ms: number;
  ok: boolean;
  estimatedUsd?: number;
}
const scope = new AsyncLocalStorage<AiUsage[]>();
export async function collectUsage<T>(
  fn: () => Promise<T>,
): Promise<{ result: T; usage: AiUsage[] }> {
  const usage: AiUsage[] = [];
  return scope.run(usage, async () => ({ result: await fn(), usage }));
}
export function currentUsage(): AiUsage[] {
  return scope.getStore() ?? [];
}
// Completion limits include reasoning tokens as well as the JSON response.
const THINKING_HEADROOM = { low: 8000, medium: 12000 };
const MODEL_RATES = {
  [SORT_MODEL]: { input: 0.75, cached: 0.075, output: 4.5 },
  [ANALYSIS_MODEL]: { input: 2.5, cached: 0.25, output: 15 },
} as const;

export async function measuredCompletion(
  stage: string,
  client: OpenAI,
  params: ChatCompletionCreateParamsNonStreaming & {
    max_completion_tokens: number;
    reasoning_effort?: keyof typeof THINKING_HEADROOM;
  },
  options?: OpenAI.RequestOptions,
): Promise<string> {
  const start = Date.now();
  let row: AiUsage = {
    stage,
    model: params.model,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    ms: 0,
    ok: false,
  };
  try {
    const effort = params.reasoning_effort ?? DEFAULT_EFFORT;
    const response = await client.chat.completions.create({
      ...params,
      store: false,
      reasoning_effort: effort,
      max_completion_tokens: params.max_completion_tokens + THINKING_HEADROOM[effort],
    }, options);
    row.model = response.model || params.model;
    row.input = response.usage?.prompt_tokens ?? 0;
    row.output = response.usage?.completion_tokens ?? 0;
    row.cacheRead = response.usage?.prompt_tokens_details?.cached_tokens ?? 0;

    const rates = MODEL_RATES[params.model as keyof typeof MODEL_RATES];
    if (rates) {
      row.estimatedUsd =
        ((row.input - row.cacheRead) * rates.input +
          row.cacheRead * rates.cached +
          row.output * rates.output) /
        1e6;
    }

    const choice = response.choices[0];
    if (choice?.finish_reason === "length") {
      throw new Error("AI output was truncated. Retry with fewer requested fields.");
    }
    if (choice?.message.refusal || choice?.finish_reason === "content_filter") {
      throw new Error("OpenAI could not process this request. Try different photos.");
    }
    const text = choice?.message.content?.trim();
    if (!text) throw new Error("OpenAI returned an empty response.");
    row.ok = true;
    return text;
  } finally {
    row.ms = Date.now() - start;
    scope.getStore()?.push(row);
    console.info(JSON.stringify({ event: "ai_usage", ...row }));
  }
}
