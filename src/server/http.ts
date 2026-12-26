import type { ZodType } from "zod";
import { auth, type SessionUser } from "./auth";
import { backendMode } from "./config";
import { withUser, type Q } from "./db";
import { badRequest, clientIp, guard, HttpError, LIMITS, notFound, rateLimit, readJson, unauthorized, type LimitName } from "./security";

export interface Ctx<P, U> {
  request: Request; url: URL; params: P; user: U;
  /** One transaction as this person. Do not call another database function inside it. */ db: <T>(fn: (q: Q) => Promise<T>) => Promise<T>;
  body: <T>(schema: ZodType<T>, maxBytes?: number) => Promise<T>;
  /** Set-Cookie values for the response. */ cookies: string[];
}
type Handler<P, U> = (c: Ctx<P, U>) => Promise<unknown>;
interface Options {
  /** Defaults: read for GET, write for everything else. Counted per address, and per person when signed in. */ limit?: LimitName;
}

function build<P, U>(o: Options, needsUser: boolean, handler: Handler<P, U>) {
  return guard<{ params: Promise<P> }>({}, async (request, context) => {
    // Reading the request first also tells Next that this route cannot be prerendered.
    const url = new URL(request.url), name = o.limit ?? (request.method === "GET" ? "read" : "write");
    backendMode();
    await rateLimit(`${name}:ip:${clientIp(request)}`, scaled(name, request));
    const { user, cookies } = await auth().current(request);
    if (needsUser && !user) throw unauthorized();
    // A page that still shows the last person must not write into the account that is signed in now.
    const meant = request.headers.get("x-forme-user");
    if (meant && meant !== user?.id) throw new HttpError(409, "other_account", "This browser is signed in to another account by now.");
    if (user) await rateLimit(`${name}:user:${user.id}`, LIMITS[name]);
    const params = (await context?.params) ?? ({} as P);
    const result = await attempt(() => handler({
      request, url, user: user as U, params, cookies,
      db: (fn) => withUser(user?.id ?? null, fn), body: (schema, max) => readJson(request, schema, max),
    }));
    const response = result instanceof Response ? result : Response.json(result ?? { ok: true });
    if (!cookies.length) return response;
    const headers = new Headers(response.headers);
    for (const c of cookies) headers.append("Set-Cookie", c);
    return new Response(response.body, { status: response.status, headers });
  });
}
/** An address that cannot be told apart from others is shared by everybody, so it gets a wider limit; people keep their own. */
function scaled(name: LimitName, request: Request) {
  const l = LIMITS[name];
  return clientIp(request) === "unknown" ? { ...l, limit: l.limit * 10 } : { ...l, limit: l.limit * 2 };
}

/** What the database refused, in words. Row level security answers like a missing row, so ids cannot be probed. */
async function attempt<T>(run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch (e) {
    const code = e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "";
    if (e instanceof HttpError) throw e;
    if (code === "42501" || code === "23503") throw notFound();
    if (code === "23505") throw new HttpError(409, "taken", "That already exists.");
    if (/^(23514|23502|22P02|22P05|22003|22007|22008|22021|22023)$/.test(code)) throw badRequest("Some of the details are not valid.");
    throw e;
  }
}

/** A route for signed-in people. */
export const userRoute = <P = object>(o: Options, handler: Handler<P, SessionUser>) => build(o, true, handler);
/** A route that visitors may use as well; user can be null. */
export const openRoute = <P = object>(o: Options, handler: Handler<P, SessionUser | null>) => build(o, false, handler);

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function uuid(value: string): string { if (!UUID.test(value)) throw notFound(); return value; }
/** For `= any ($1)` without array parameters, which the two drivers encode differently. */
export const ids = (n: number) => `(select jsonb_array_elements_text($${n}::text::jsonb))`;
