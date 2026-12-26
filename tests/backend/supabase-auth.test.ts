import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** The Supabase adapter against a stand-in for its HTTP interface, written from the installed client. It is no proof for a hosted project. */
const asked: { path: string; body: Record<string, unknown> }[] = [];
let answer: (path: string) => Response;
beforeEach(() => {
  vi.resetModules();
  asked.length = 0;
  for (const [k, v] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.test", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "pub", SUPABASE_SECRET_KEY: "sec", DATABASE_URL: "postgres://x", APP_ORIGIN: "https://forme.test" })) vi.stubEnv(k, v);
  vi.stubGlobal("fetch", async (u: string | URL | Request, i?: RequestInit) => {
    const url = new URL(u instanceof Request ? u.url : u);
    asked.push({ path: url.pathname, body: i?.body ? (JSON.parse(String(i.body)) as Record<string, unknown>) : {} });
    return answer(url.pathname);
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
const adapter = async () => (await import("@/server/auth/supabase")).supabaseAuth, request = new Request("https://forme.test/api");

it("offers Google and Apple only when the project has them switched on", async () => {
  answer = () => Response.json({ external: { google: true, apple: false, email: true } });
  expect(await (await adapter()).services()).toEqual(["google"]);
  vi.resetModules();
  answer = () => new Response("down", { status: 500 });
  expect(await (await adapter()).services()).toEqual([]);
});
it("starts Google with a proof kept in a cookie, and returns to this site only", async () => {
  const { url, cookies } = await (await adapter()).startService(request, "google"), to = new URL(url);
  expect([to.origin, to.searchParams.get("provider"), to.searchParams.get("redirect_to")]).toEqual(["https://ref.supabase.test", "google", "https://forme.test/api/auth/callback"]);
  expect(to.searchParams.get("code_challenge")).toBeTruthy();
  expect(cookies.join()).toMatch(/code-verifier.*HttpOnly/i);
});
it("gives known and unknown addresses the same answer at signup", async () => {
  answer = () => Response.json({ id: "00000000-0000-4000-8000-000000000001", email: "a@example.com", identities: [] });
  const { madeId: _, ...fresh } = await (await adapter()).signUp(request, "a@example.com", "a long password");
  expect(_).toBeTruthy();
  expect(fresh).toMatchObject({ user: null, needsConfirmation: true });
  answer = () => Response.json({ code: 422, error_code: "user_already_exists", msg: "x" }, { status: 422 });
  expect(await (await adapter()).signUp(request, "a@example.com", "a long password")).toMatchObject({ user: null, needsConfirmation: true });
});
it("sends mails back to the confirm route", async () => {
  answer = () => Response.json({});
  const a = await adapter();
  await a.requestReset(request, "a@example.com");
  await a.resend(request, "a@example.com");
  expect(asked.map((x) => x.path)).toEqual(["/auth/v1/recover", "/auth/v1/resend"]);
});
