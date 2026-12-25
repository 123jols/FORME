import { unstable_rethrow } from "next/navigation";
import { errorResponse } from "./errors";
import { assertSameOrigin, clientIp } from "./origin";
import { LIMITS, rateLimit, type LimitName } from "./rate-limit";

export interface GuardOptions {
  /** Counted per address before the handler runs. Count per user inside it with rateLimit(`upload:${userId}`, LIMITS.upload). */
  limit?: LimitName;
}

/**
 * Wrap every route handler: `export const POST = guard({ limit: "write" }, async (request, { params }) => ...)`.
 * Same-origin check on mutations, rate limit, no caching unless the handler says so, and errors that leak nothing.
 */
export function guard<C>(options: GuardOptions, handler: (request: Request, context: C) => Response | Promise<Response>) {
  return async (request: Request, context: C): Promise<Response> => {
    try {
      // Touching the request first tells Next that no answer may be made at build time and kept: /api/cron became a stored 404.
      void request.headers.get("host");
      assertSameOrigin(request);
      if (options.limit) await rateLimit(`${options.limit}:ip:${clientIp(request)}`, LIMITS[options.limit]);
      const response = await handler(request, context);
      if (response.headers.has("Cache-Control")) return response;
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", "private, no-store");
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    } catch (error) {
      unstable_rethrow(error);
      return errorResponse(error);
    }
  };
}
