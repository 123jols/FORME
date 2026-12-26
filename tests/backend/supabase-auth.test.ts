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

const ID = "00000000-0000-4000-8000-000000000001";
const person = (p: object = {}) => ({ id: ID, email: "a@example.com", app_metadata: {}, user_metadata: {}, identities: [{ id: "x" }], ...p });
const token = (sub: string) => [{ alg: "HS256", typ: "JWT" }, { sub, email: "a@example.com", exp: Math.floor(Date.now() / 1000) + 3600, amr: [] }].map((x) => Buffer.from(JSON.stringify(x)).toString("base64url")).join(".") + ".c2ln";
const session = (user: object) => ({ access_token: token(ID), refresh_token: "r", token_type: "bearer", expires_in: 3600, user });
const contested = () => asked.filter((x) => x.path === `/auth/v1/admin/users/${ID}`);

it("lets no password count once a second signup reached an unconfirmed address", async () => {
  // The project answers with the account as the earlier signup made it.
  answer = () => Response.json(person({ user_metadata: { signup: "earlier" } }));
  expect(await (await adapter()).signUp(request, "a@example.com", "a long password")).toMatchObject({ user: null, needsConfirmation: true });
  expect(contested()).toHaveLength(1);
  expect(contested()[0].body).toMatchObject({ app_metadata: { choose_password: true } });
  expect(contested()[0].body.password).not.toBe("a long password");
});
it("leaves the password of a first signup, and of a confirmed owner, alone", async () => {
  answer = () => Response.json(person({ user_metadata: asked.at(-1)!.body.data }));
  await (await adapter()).signUp(request, "a@example.com", "a long password");
  answer = () => Response.json(person({ identities: [] }));
  await (await adapter()).signUp(request, "a@example.com", "a long password");
  expect(contested()).toHaveLength(0);
});
it("answers as usual when the project has just sent a mail there", async () => {
  vi.doMock("@/server/db", () => ({ systemTx: async () => [{ id: ID }] }));
  try {
    answer = (path) => (path.endsWith("/signup") ? Response.json({ code: 429, error_code: "over_email_send_rate_limit", msg: "x" }, { status: 429 }) : Response.json(person()));
    expect(await (await adapter()).signUp(request, "a@example.com", "a long password")).toEqual({ user: null, cookies: [], needsConfirmation: true });
    expect(contested()).toHaveLength(1);
  } finally { vi.doUnmock("@/server/db"); }
});
it("replaces the old password when a reset link is what confirms the address", async () => {
  const open = async (confirmed: string) => {
    asked.length = 0;
    const user = person({ email_confirmed_at: confirmed });
    answer = (path) => Response.json(path.endsWith("/verify") ? session(user) : user);
    const r = await (await adapter()).confirm(request, "x".repeat(40), "recovery", () => false);
    expect(r.user?.id).toBe(ID);
    expect(r.cookies.length).toBeGreaterThan(0);
    return asked.filter((x) => x.path === "/auth/v1/user" && "password" in x.body).length;
  };
  expect(await open(new Date().toISOString())).toBe(1);
  expect(await open("2026-01-01T00:00:00Z")).toBe(0);
});
it("opens nobody else's reset link over the person who is signed in", async () => {
  const other = "00000000-0000-4000-8000-000000000002", user = person({ email_confirmed_at: "2026-01-01T00:00:00Z" });
  answer = (path) => (path.endsWith("/verify") ? Response.json(session(user)) : path.endsWith("/logout") ? new Response(null, { status: 204 }) : Response.json(person({ id: other })));
  const value = `base64-${Buffer.from(JSON.stringify({ ...session(person({ id: other })), access_token: token(other), expires_at: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}`;
  const signedIn = new Request("https://forme.test/api", { headers: { cookie: `sb-ref-auth-token=${value}` } });
  expect((await (await adapter()).current(signedIn)).user?.id).toBe(other);
  expect(await (await adapter()).confirm(signedIn, "x".repeat(40), "recovery", () => true)).toEqual({ user: null, cookies: [], other: true });
});
