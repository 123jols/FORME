/** The sentence to show when an account action failed. */
import { ApiError } from "./api";

const TEXT: Record<string, string> = {
  offline: "Your connection was interrupted. Try again.",
  wrong_credentials: "We couldn't sign you in. Check your details and try again.",
  unconfirmed: "Open the link in the mail we sent you, then sign in.",
  rate_limited: "Too many attempts. Wait a while and try again.",
};
export function authMessage(e: unknown): string {
  if (!(e instanceof ApiError)) return "That did not work. Try again.";
  // A server that is in the way, not one that refused.
  if (e.code === "failed" && e.status >= 500) return TEXT.offline;
  if (e.code === "invalid" && e.fields.includes("email")) return "Please check your email address.";
  if (e.code === "invalid" && e.fields.some((f) => f === "password" || f === "next")) return "Use a password of 10 to 200 characters.";
  return TEXT[e.code] ?? e.message;
}
