export const SORT_MODEL = "gpt-5.4-mini";
export const ANALYSIS_MODEL = "gpt-5.4";

// Exact IDs keep browser requests from selecting arbitrary billed models.
export const MODEL_OPTIONS = [
  { id: SORT_MODEL, displayName: "GPT-5.4 mini", description: "Faster and less expensive for sorting or drafting." },
  { id: ANALYSIS_MODEL, displayName: "GPT-5.4", description: "For detailed listings and harder-to-identify items." },
];
const MAX_MODEL_ID_LEN = 64;

/** True when `model` is a non-empty string this deployment is allowed to call. */
export function isAllowedModel(model: unknown): model is string {
  return (
    typeof model === "string" &&
    model.length > 0 &&
    model.length <= MAX_MODEL_ID_LEN &&
    MODEL_OPTIONS.some((option) => option.id === model)
  );
}

/**
 * Return the requested model only when it passes the allowlist; otherwise the
 * trusted fallback. Trims surrounding whitespace before checking. Use this in any
 * route that accepts a client-supplied model id.
 */
export function resolveModel(requested: unknown, fallback: string): string {
  const m = typeof requested === "string" ? requested.trim() : "";
  return isAllowedModel(m) ? m : fallback;
}

export const LISTING_EFFORTS = ["low", "medium"] as const;
export type ListingEffort = (typeof LISTING_EFFORTS)[number];
export const DEFAULT_EFFORT: ListingEffort = "low";

/** True for models that think by default and take an effort setting. */
export function thinksByDefault(model: string): boolean {
  return isAllowedModel(model);
}

/** Client-supplied effort, limited to the levels the UI offers. */
export function resolveEffort(requested: unknown): ListingEffort {
  return LISTING_EFFORTS.includes(requested as ListingEffort)
    ? (requested as ListingEffort)
    : DEFAULT_EFFORT;
}
