import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { redact } from "./redact";

/** An error whose message is safe to show to the person using the app. Anything else becomes a plain 500. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const badRequest = (message = "That request is not valid.") => new HttpError(400, "bad_request", message);
export const unauthorized = (message = "Sign in to continue.") => new HttpError(401, "unauthorized", message);
export const forbidden = (message = "You cannot do that.") => new HttpError(403, "forbidden", message);
/** Use for rows that belong to someone else too, so ids cannot be probed. */
export const notFound = (message = "Not found.") => new HttpError(404, "not_found", message);
export const tooLarge = (message = "That is too large.") => new HttpError(413, "too_large", message);
export const unavailable = (message: string) => new HttpError(503, "unavailable", message);

export interface ErrorBody { error: { code: string; message: string; fields?: string[]; ref?: string } }

/** Turns anything thrown into a response that reveals nothing internal. Unknown errors are logged, redacted, under `ref`. */
export function errorResponse(error: unknown): Response {
  if (error instanceof HttpError) {
    return reply(error.status, { error: { code: error.code, message: error.message } }, error.headers);
  }
  if (error instanceof ZodError) {
    // Paths only: zod messages can repeat what was sent.
    const fields = [...new Set(error.issues.map((issue) => issue.path.join(".")).filter(Boolean))].slice(0, 20);
    return reply(400, { error: { code: "invalid", message: "Some of the details are not valid.", fields } });
  }
  const ref = randomUUID().slice(0, 8);
  console.error(`[${ref}] ${describe(error)}`);
  return reply(500, { error: { code: "internal", message: "Something went wrong on our side.", ref } });
}

/** Name, message and stack positions of an error, with personal data and secrets masked. */
export function describe(error: unknown): string {
  if (!(error instanceof Error)) return "A value that is not an Error was thrown.";
  const at = error.stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 4).join("\n") ?? "";
  return redact(`${error.name}: ${error.message}\n${at}`);
}

function reply(status: number, body: ErrorBody, headers: Record<string, string> = {}): Response {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
