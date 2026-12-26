"use client";
/** Calls to our own server. Every failure becomes an ApiError with a sentence that can be shown. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter = 0, /** Names of what was not valid. */ readonly fields: string[] = []) { super(message); this.name = "ApiError"; }
}
/** Asked before somebody is signed in, or to change who is. */
const ANYBODY = /^\/api\/auth\/(sign-in|sign-up|sign-out|verify|service)$/;
let who: () => string | undefined = () => undefined, moved = () => {};
/** Set by the account code: whose page this is, and what to do when the browser belongs to somebody else by now. */
export function speakFor(me: () => string | undefined, onMoved: () => void): void { who = me; moved = onMoved; }
/** Every request that changes something says for whom, so the server refuses it (409 other_account) when another tab has signed in somebody else. */
export async function api<T>(path: string, o: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; json?: unknown; body?: Blob; signal?: AbortSignal; /** Instead of the person signed in on this page. */ as?: string } = {}): Promise<T> {
  const method = o.method ?? (o.json !== undefined || o.body ? "POST" : "GET");
  const as = o.as ?? (method === "GET" || ANYBODY.test(path) || (path === "/api/auth/password" && method === "POST") ? undefined : who());
  let r: Response;
  try {
    r = await fetch(path, {
      method, credentials: "same-origin", signal: o.signal,
      ...(o.json !== undefined ? { body: JSON.stringify(o.json) } : o.body ? { body: o.body } : {}),
      headers: { ...(o.json !== undefined ? { "Content-Type": "application/json" } : o.body ? { "Content-Type": o.body.type } : {}), ...(as ? { "X-Forme-User": as } : {}) },
    });
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new ApiError(0, "offline", "There is no connection to the server.");
  }
  const data = (await r.json().catch(() => null)) as { error?: { code?: string; message?: string; fields?: string[] } } | null;
  if (r.status === 409 && data?.error?.code === "other_account") moved();
  if (!r.ok) throw new ApiError(r.status, data?.error?.code ?? "failed", data?.error?.message ?? "The server did not answer properly.", Number(r.headers.get("Retry-After")) || 0, data?.error?.fields);
  return data as T;
}
