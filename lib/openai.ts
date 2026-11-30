import OpenAI from "openai";

let client: OpenAI | null = null;

export function getClient(): OpenAI {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it in Vercel → Settings → Environment Variables (or in .env.local for local dev)."
    );
  }
  if (!client) {
    client = new OpenAI({ apiKey });
  }
  return client;
}

// Mirrors _load_model_json() in the Python script: strip code fences, then fall
// back to grabbing the outermost {...} block.
export function parseModelJson<T = unknown>(raw: string): T {
  let text = (raw || "").trim();
  text = text.replace(/^```(?:json)?\s*/gm, "").replace(/\s*```$/gm, "");
  try {
    return JSON.parse(text) as T;
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]) as T;
    }
    throw new Error("Model did not return valid JSON.");
  }
}

// ── Account-level OpenAI failures ─────────────────────────────────────────
// A bad/missing key, missing model access, or exhausted credits makes EVERY
// call fail, so retrying or degrading is pointless — it just surfaces a vague
// error. Detect these and throw a typed error so routes can show the real cause.
export class OpenAIAuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "OpenAIAuthError";
    this.status = status;
  }
}

export function openAIAuthError(e: unknown): OpenAIAuthError | null {
  if (e instanceof OpenAIAuthError) return e;
  const status =
    e && typeof e === "object" && "status" in e
      ? Number((e as { status?: number }).status)
      : undefined;
  const message =
    e && typeof e === "object" && "message" in e
      ? String((e as { message?: unknown }).message ?? "")
      : "";
  if (status === 401)
    return new OpenAIAuthError(
      "OpenAI rejected your API key (401). Check that OPENAI_API_KEY is set correctly in your environment variables.",
      401
    );
  const code = e instanceof OpenAI.APIError ? e.code : undefined;
  if (status === 403 || code === "model_not_found")
    return new OpenAIAuthError(
      "Your OpenAI API key isn't permitted to use this model. Check the key's access in the OpenAI API dashboard.",
      403
    );
  if (status === 402 || code === "insufficient_quota" || /billing|insufficient_quota/i.test(message))
    return new OpenAIAuthError(
      "Your OpenAI account can't cover this request — add credits/billing in the OpenAI API dashboard, then try again.",
      402
    );
  return null;
}
