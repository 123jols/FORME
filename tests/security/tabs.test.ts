import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { readMail } from "@/server/auth/outbox";
import { systemTx } from "@/server/db";
import { freshBackend, owned, START_MS } from "../backend/harness";

/** Two tabs of one browser: same storage, same cookies, each with its own memory. The app's own stores, sync code and routes. */
const ORIGIN = "http://forme.test", PASSWORD = "a long password", API = join(import.meta.dirname, "..", "..", "src", "app", "api");
let stop: () => Promise<void>;
beforeAll(async () => { stop = await freshBackend(); }, START_MS);
afterAll(() => stop());

let storage = new IDBFactory();
const cookies = new Map<string, string>();
async function send(address: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(address, ORIGIN), method = init.method ?? "GET", headers = new Headers(init.headers);
  headers.set("host", "forme.test"); headers.set("origin", ORIGIN); headers.set("cookie", [...cookies].map((c) => c.join("=")).join("; "));
  const route = (await import(/* @vite-ignore */ pathToFileURL(join(API, url.pathname.replace("/api/", ""), "route.ts")).href)) as Record<string, (r: Request, c: object) => Promise<Response>>;
  const r = await route[method](new Request(url, { ...init, method, headers }), { params: Promise.resolve({}) });
  for (const c of r.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(c)!; if (/Max-Age=0/.test(c)) cookies.delete(name); else cookies.set(name, value); }
  return r;
}
async function tab() {
  vi.resetModules();
  let reloads = 0;
  // The message between tabs is left out: a sleeping tab gets it late, and not every path sends it.
  const window = { addEventListener() {}, location: { reload: () => { reloads++; } } };
  for (const [k, v] of Object.entries({
    indexedDB: storage, BroadcastChannel: undefined, document: { addEventListener() {}, visibilityState: "visible" }, window,
    fetch: async (u: string, i?: RequestInit) => (u.startsWith("/api/") ? send(u, i) : Response.json({ version: 1, garments: [] })),
  })) vi.stubGlobal(k, v);
  const state = await import("@/state"), sync = await import("@/lib/sync");
  await state.hydrateAll();
  sync.startAccount();
  await vi.waitFor(() => { const s = sync.useAccount.getState(); if (s.status === "unknown" || s.sync === "syncing") throw new Error("busy"); }, 5000);
  return { state, sync, reloads: () => reloads, /** The one global window is this tab's again. */ front: () => vi.stubGlobal("window", window) };
}
async function account(email: string) {
  await send("/api/auth/sign-up", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: PASSWORD }) });
  await send((await readMail(email))[0].link!);
}
const pieces = (email: string) => systemTx((q) => q<{ id: string }>("select c.id from public.closet_items c join auth.users u on u.id = c.user_id where u.email = $1", [email]));
const settled = () => new Promise((r) => setTimeout(r, 300));

it("a tab that still shows Ana never writes into Ben's account", async () => {
  await account("ben@example.com");
  cookies.clear();
  await account("ana@example.com");
  const old = await tab();
  old.state.useLibrary.setState({ closet: [owned("anas-dress")] });
  await old.sync.syncNow();
  expect(await pieces("ana@example.com")).toEqual([{ id: "anas-dress" }]);

  // Another tab: sign out, erase this browser (Settings), and Ben signs in.
  const other = await tab();
  await send("/api/auth/sign-out", { method: "POST" });
  await other.state.eraseLocalData();
  const bens = await tab();
  await bens.sync.signIn("ben@example.com", PASSWORD);
  expect(bens.sync.useAccount.getState()).toMatchObject({ user: { email: "ben@example.com" }, question: null, sync: "idle" });

  await old.sync.syncNow();
  await settled();
  await old.sync.refreshAccount();
  await old.sync.syncNow();
  await settled();
  expect(await pieces("ben@example.com")).toEqual([]);
}, 60_000);

it("nor through a request that is not a sync", async () => {
  // Ana's old tab again: it believes in Ana while the cookie is Ben's.
  const old = await tab();
  old.sync.useAccount.setState((s) => ({ user: s.user && { ...s.user, id: "00000000-0000-4000-8000-000000000000" } }));
  await expect(old.sync.api("/api/profile", { method: "PATCH", json: { displayName: "Ana" } })).rejects.toMatchObject({ status: 409 });
});

it("nor by an edit in Ana's window before it has heard of the erase", async () => {
  storage = new IDBFactory();
  cookies.clear();
  await account("bea@example.com");
  cookies.clear();
  await account("amy@example.com");
  const old = await tab();
  old.state.useLibrary.setState({ closet: [owned("amys-dress")] });
  await old.sync.syncNow();
  const other = await tab();
  await send("/api/auth/sign-out", { method: "POST" });
  await other.state.eraseLocalData();
  const beas = await tab();
  await beas.sync.signIn("bea@example.com", PASSWORD);

  old.front();
  old.state.useLibrary.setState((s) => ({ closet: [...s.closet, owned("amys-shoes")] }));
  await old.state.flushAll();
  expect(old.reloads()).toBe(1);
  const next = await tab();
  await next.sync.syncNow();
  expect(next.sync.useAccount.getState()).toMatchObject({ user: { email: "bea@example.com" }, sync: "idle" });
  expect(await pieces("bea@example.com")).toEqual([]);
}, 60_000);

it("nor from the window of a guest whose data was erased, when the next person signs up", async () => {
  storage = new IDBFactory();
  cookies.clear();
  const guest = await tab();
  guest.state.useLibrary.setState({ closet: [owned("guests-coat")] });
  await guest.state.flushAll();
  await (await tab()).state.eraseLocalData();
  const cals = await tab();
  await cals.sync.signUp("cal@example.com", PASSWORD);
  await send((await readMail("cal@example.com"))[0].link!);

  // Shown again before Cal's own page has loaded: it asks who is signed in.
  guest.front();
  await guest.sync.refreshAccount();
  await guest.sync.syncNow();
  await settled();
  expect(await pieces("cal@example.com")).toEqual([]);
  expect(guest.reloads()).toBe(1);
}, 60_000);
