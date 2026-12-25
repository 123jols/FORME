/** Claude on the server. The key never reaches the browser, and nothing about the request is logged. */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import type { Availability } from "../providers/types";
import { HttpError, unavailable } from "@/server/security";

export const CLAUDE_MODEL = "claude-opus-5-6";
const key = () => process.env.ANTHROPIC_API_KEY?.trim() || undefined;
export const NO_KEY = "No AI service is set up for this copy of FORME.";
export const claudeStatus = (): Availability => (key() ? { available: true } : { available: false, reason: NO_KEY });

type Content = NonNullable<Anthropic.Beta.BetaMessageParam["content"]>;
export interface Ask<T> { system: string; content: Content; schema: z.ZodType<T>; effort: "low" | "medium"; signal?: AbortSignal; timeoutMs: number }
export type AskClaude = <T>(o: Ask<T>) => Promise<T>;

/** One structured answer, checked against `schema`. Every failure becomes a sentence a person can act on. */
export const askClaude: AskClaude = async ({ system, content, schema, effort, signal, timeoutMs }) => {
  const apiKey = key();
  if (!apiKey) throw unavailable(NO_KEY);
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: timeoutMs });
  try {
    const r = await client.beta.messages.parse({
      model: CLAUDE_MODEL, max_tokens: 16_000, system, messages: [{ role: "user", content }],
      output_config: { effort, format: betaZodOutputFormat(schema) }, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    }, { signal });
    if (r.stop_reason === "refusal") throw new HttpError(422, "refused", "Claude did not want to work on this. Use the local version instead.");
    const parsed = r.stop_reason === "end_turn" ? schema.safeParse(r.parsed_output) : null;
    if (!parsed?.success) throw new HttpError(502, "bad_answer", "Claude's answer could not be used. Try again, or use the local version.");
    return parsed.data;
  } catch (e) { throw translate(e); }
};
export function translate(e: unknown): unknown {
  if (e instanceof HttpError) return e;
  if (e instanceof Anthropic.APIUserAbortError) return new HttpError(499, "cancelled", "Cancelled.");
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new HttpError(504, "timeout", "Claude took too long. Try again, or use the local version.");
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return new HttpError(503, "bad_key", "The AI key of this server is not accepted. The local version still works.");
  if (e instanceof Anthropic.RateLimitError) return new HttpError(503, "busy", "Claude is busy. Try again in a minute, or use the local version.");
  if (e instanceof Anthropic.BadRequestError) return new HttpError(502, "rejected", "Claude could not take this request. Use the local version instead.");
  if (e instanceof Anthropic.APIError) return new HttpError(502, "unreachable", "Claude could not be reached. The local version still works.");
  // parse() throws a plain error when the answer was cut off or is not valid JSON.
  if (e instanceof Anthropic.AnthropicError || e instanceof SyntaxError) return new HttpError(502, "bad_answer", "Claude's answer could not be used. Try again, or use the local version.");
  return e;
}
