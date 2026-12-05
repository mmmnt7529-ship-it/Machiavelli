import Anthropic from "@anthropic-ai/sdk";

const g = globalThis as unknown as { __mbAnthropic?: Anthropic | null };

/** Default model; override with AI_MODEL. */
export const MODEL = process.env.AI_MODEL ?? "claude-opus-5-5";

/**
 * Server-side refusal fallback: on a policy decline the API re-runs the
 * request on a fallback model chosen by refusal category.
 */
export const FALLBACK_BETA = "server-side-fallback-2026-07-01";

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

export function getClient(): Anthropic | null {
  if (g.__mbAnthropic !== undefined) return g.__mbAnthropic;
  g.__mbAnthropic = aiEnabled() ? new Anthropic() : null;
  return g.__mbAnthropic;
}
