import { describe, expect, it, vi } from "vitest";
import type OpenAI from "openai";
import { collectUsage, measuredCompletion } from "@/lib/ai-usage";
import { ANALYSIS_MODEL, SORT_MODEL, resolveEffort, resolveModel } from "@/lib/models";

describe("OpenAI models", () => {
  it("accepts configured models and falls back for old or unknown IDs", () => {
    expect(resolveModel(SORT_MODEL, ANALYSIS_MODEL)).toBe(SORT_MODEL);
    expect(resolveModel("claude-opus-4-8", ANALYSIS_MODEL)).toBe(ANALYSIS_MODEL);
    expect(resolveModel("arbitrary-model", SORT_MODEL)).toBe(SORT_MODEL);
  });

  it("only accepts low or medium reasoning effort from the client", () => {
    expect(resolveEffort("medium")).toBe("medium");
    expect(resolveEffort("high")).toBe("low");
    expect(resolveEffort(undefined)).toBe("low");
  });

  const run = (create: ReturnType<typeof vi.fn>) =>
    measuredCompletion(
      "analysis",
      { chat: { completions: { create } } } as unknown as OpenAI,
      {
        model: ANALYSIS_MODEL,
        max_completion_tokens: 300,
        reasoning_effort: "medium",
        response_format: {
          type: "json_schema",
          json_schema: { name: "listing", strict: true, schema: { type: "object" } },
        },
        messages: [{ role: "user", content: "Return a listing." }],
      },
    );

  it("keeps structured output, adds reasoning headroom and accounts for cached tokens", async () => {
    const create = vi.fn().mockResolvedValue({
      model: ANALYSIS_MODEL,
      choices: [{ finish_reason: "stop", message: { content: "{}" } }],
      usage: {
        prompt_tokens: 100,
        completion_tokens: 50,
        prompt_tokens_details: { cached_tokens: 40 },
      },
    });
    const { result, usage } = await collectUsage(() => run(create));
    expect(result).toBe("{}");
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        store: false,
        reasoning_effort: "medium",
        max_completion_tokens: 12300,
        response_format: {
          type: "json_schema",
          json_schema: { name: "listing", strict: true, schema: { type: "object" } },
        },
      }),
      undefined,
    );
    expect(usage[0]).toMatchObject({ input: 100, output: 50, cacheRead: 40, ok: true });
    expect(usage[0].estimatedUsd).toBeCloseTo(0.00091, 8);
  });

  it.each([
    ["length", null, /truncated/],
    ["stop", "I cannot process these photos.", /could not process/],
  ])("rejects incomplete or refused completions", async (finish_reason, refusal, error) => {
    const create = vi.fn().mockResolvedValue({
      choices: [{ finish_reason, message: { content: "{}", refusal } }],
    });
    await expect(run(create)).rejects.toThrow(error);
  });
});
