"use client";
/** Calls to our own server. Every failure becomes an ApiError with a sentence that can be shown. */
export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfter = 0, /** Names of what was not valid. */ readonly fields: string[] = []) { super(message); this.name = "ApiError"; }
}
export async function api<T>(path: string, o: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; json?: unknown; body?: Blob; signal?: AbortSignal; /** Id of the person this is about. Refused when the browser is signed in as somebody else by now. */ as?: string } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: o.method ?? (o.json !== undefined || o.body ? "POST" : "GET"), credentials: "same-origin", signal: o.signal,
      ...(o.json !== undefined ? { body: JSON.stringify(o.json) } : o.body ? { body: o.body } : {}),
      headers: { ...(o.json !== undefined ? { "Content-Type": "application/json" } : o.body ? { "Content-Type": o.body.type } : {}), ...(o.as ? { "X-Forme-User": o.as } : {}) },
    });
  } catch (e) {
    if (o.signal?.aborted) throw e;
    throw new ApiError(0, "offline", "There is no connection to the server.");
  }
  const data = (await r.json().catch(() => null)) as { error?: { code?: string; message?: string; fields?: string[] } } | null;
  if (!r.ok) throw new ApiError(r.status, data?.error?.code ?? "failed", data?.error?.message ?? "The server did not answer properly.", Number(r.headers.get("Retry-After")) || 0, data?.error?.fields);
  return data as T;
}
