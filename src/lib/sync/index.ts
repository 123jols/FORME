"use client";
/** Accounts in the browser. Call startAccount() once after hydrateAll(). Guests lose nothing by never signing in. */
import { createStore as idbStore, del, get, set } from "idb-keyval";
import { create } from "zustand";
import { flushAll, libraryIsEmpty, pickLibrary, readBlob, useLibrary, useStudio, useWardrobe } from "@/state";
import { setRemoteResolver } from "@/state/blobs";
import { emptyLibrary } from "@/state/schema";
import { api, ApiError } from "./api";
import { newShadow, type Shadow, type Snapshot } from "./diff";
import { runSync, type Local, type Remote, type SyncReport } from "./engine";

export { api, ApiError } from "./api";
export interface AccountUser { id: string; email: string; moderator: boolean }
export interface AccountState {
  /** unavailable: this server has no accounts; `message` says why. offline: could not ask yet. */
  status: "unknown" | "guest" | "signed-in" | "unavailable" | "offline"; user: AccountUser | null; message: string | null;
  sync: "idle" | "syncing" | "failed"; syncedAt: string | null; report: SyncReport | null;
  /**
   * Nothing leaves this browser until the person has answered. Show user.email with the question.
   * guest-data: there is work from before signing in. Offer bringGuestData() (add it to the account) or adoptAccountData() (discard it).
   * other-account: this browser holds another account's data. Offer adoptAccountData() or signOut().
   */
  question: "guest-data" | "other-account" | null;
}
export const useAccount = create<AccountState>(() => ({ status: "unknown", user: null, message: null, sync: "idle", syncedAt: null, report: null, question: null }));

const KEY = "sync", db = idbStore("forme", "state");
const readShadow = async () => (await get<Shadow>(KEY, db)) ?? null;
const local: Local = {
  read: () => {
    const { favorites, recent, memory } = useWardrobe.getState();
    return { library: pickLibrary(useLibrary.getState()), versions: useStudio.getState().versions, wardrobe: { favorites, recent, memory } };
  },
  write: async (s) => { put(s); await flushAll(); },
  readShadow, writeShadow: (s) => set(KEY, s, db), readImage: readBlob,
};
function put({ library, versions, wardrobe }: Snapshot): void {
  useLibrary.setState({ ...library, layout: library.layout });
  useStudio.setState({ versions });
  useWardrobe.setState(wardrobe);
}
const remote: Remote = {
  sync: (r) => api("/api/sync", { json: r }),
  upload: async (key, kind, image) => {
    try { return await api<{ path: string }>(`/api/uploads?kind=${kind}&key=${encodeURIComponent(key)}`, { body: image }); } catch (e) {
      if (e instanceof ApiError && e.status === 429) return "later";
      if (e instanceof ApiError && [400, 413, 415, 422].includes(e.status)) return "refused";
      throw e;
    }
  },
};

const DELAY = 4000, EVERY = 5 * 60_000;
let running: Promise<void> | null = null, again = false, timer: ReturnType<typeof setTimeout> | null = null;
/** Sends and fetches what changed. Calls during a run are joined into one more run. */
export function syncNow(force = true): Promise<void> {
  if (running) { again = true; return running; }
  return (running = (async () => {
    const { user, question } = useAccount.getState();
    if (!user || question) return;
    useAccount.setState({ sync: "syncing" });
    try {
      const run = () => runSync(local, remote, user.id, force);
      // One tab at a time.
      const report = navigator.locks ? await navigator.locks.request("forme-sync", run) : await run();
      useAccount.setState({ sync: "idle", syncedAt: new Date().toISOString(), report, message: null });
      if (report.waiting) later(10 * 60_000);
    } catch (e) {
      const known = e instanceof ApiError;
      if (known && e.status === 401) useAccount.setState({ status: "guest", user: null, sync: "idle", message: "Your session has ended. Sign in again to keep syncing." });
      else useAccount.setState({ sync: "failed", message: known ? e.message : "Syncing stopped. Your data is safe in this browser." });
      if (known && e.status !== 401) later(Math.max(e.retryAfter * 1000, 60_000));
    }
  })().finally(() => { running = null; if (again) { again = false; later(DELAY, false); } }));
}
function later(ms: number, force = true): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void syncNow(force); }, ms);
}

const nothingHere = () => { const s = local.read(); return libraryIsEmpty(s.library) && !s.library.layout && !s.library.liked.length && !s.library.dismissed.length && !s.versions.length && !s.wardrobe.favorites.length && !s.wardrobe.recent.length; };
interface Session { available: boolean; reason?: string; user: AccountUser | null }
/** Asks the server who is signed in. */
export async function refreshAccount(): Promise<void> {
  let s: Session;
  try { s = await api<Session>("/api/auth/session"); } catch { useAccount.setState((x) => ({ status: x.user ? x.status : "offline" })); return; }
  if (!s.available) return useAccount.setState({ status: "unavailable", user: null, message: s.reason ?? null });
  const shadow = s.user ? await readShadow().catch(() => null) : null;
  const question = !s.user ? null : shadow ? (shadow.userId === s.user.id ? null : "other-account") : nothingHere() ? null : "guest-data";
  useAccount.setState({ status: s.user ? "signed-in" : "guest", user: s.user, message: null, question });
  if (s.user) await syncNow();
}
/** Yes to "guest-data": everything made here so far joins the account. */
export async function bringGuestData(): Promise<void> {
  if (useAccount.getState().question !== "guest-data") return;
  useAccount.setState({ question: null });
  await syncNow();
}
/** Replaces what is in this browser by the account's data. */
export async function adoptAccountData(): Promise<void> {
  const { user } = useAccount.getState();
  if (!user) return;
  await local.write({ library: emptyLibrary(), versions: [], wardrobe: { favorites: [], recent: [], memory: {} } });
  await local.writeShadow(newShadow(user.id));
  useAccount.setState({ question: null });
  await syncNow();
}

let started = false;
export function startAccount(): void {
  if (started) return;
  started = true;
  setRemoteResolver(signedUrl);
  void refreshAccount();
  const changed = () => { if (useAccount.getState().user) later(DELAY, false); };
  useLibrary.subscribe(changed);
  useStudio.subscribe((now, before) => { if (now.versions !== before.versions) changed(); });
  useWardrobe.subscribe((now, before) => { if (now.favorites !== before.favorites || now.recent !== before.recent || now.memory !== before.memory) changed(); });
  window.addEventListener("online", () => void refreshAccount());
  document.addEventListener("visibilitychange", () => {
    const at = useAccount.getState().syncedAt;
    if (document.visibilityState === "visible" && at && Date.now() - Date.parse(at) > EVERY) void syncNow();
  });
}

/** needsConfirmation: a mail with a link is on its way and nobody is signed in yet. */
export async function signUp(email: string, password: string): Promise<{ needsConfirmation: boolean }> {
  const r = await api<{ needsConfirmation: boolean }>("/api/auth/sign-up", { json: { email, password } });
  if (!r.needsConfirmation) {
    await refreshAccount();
    // A new account made right here, by the person who made the data.
    await bringGuestData();
  }
  return r;
}
/** Afterwards look at useAccount().question. */
export async function signIn(email: string, password: string): Promise<void> {
  await api("/api/auth/sign-in", { json: { email, password } });
  await refreshAccount();
}
/** The data stays in this browser unless the caller also runs eraseLocalData() from @/state. */
export async function signOut(): Promise<void> {
  await syncNow().catch(() => {});
  await api("/api/auth/sign-out", { method: "POST", json: {} });
  useAccount.setState({ status: "guest", user: null, report: null, question: null });
}
/** Removes the account and everything stored for it. What is in this browser stays, as guest data. */
export async function deleteAccount(password: string): Promise<void> {
  await api("/api/account", { method: "DELETE", json: { password } });
  await del(KEY, db);
  useAccount.setState({ status: "guest", user: null, report: null, syncedAt: null, question: null });
}
/** Link to a ZIP with everything the account holds. */
export const EXPORT_URL = "/api/account/export";

// Signed links, asked for together and reused while they are valid.
const links = new Map<string, { url: string; until: number }>();
let batch: { paths: Set<string>; done: Promise<Record<string, string>> } | null = null;
async function fetchLinks(paths: Set<string>): Promise<Record<string, string>> {
  await new Promise((r) => setTimeout(r, 20));
  if (batch?.paths === paths) batch = null;
  const { urls, expiresIn } = await api<{ urls: Record<string, string>; expiresIn: number }>("/api/uploads/urls", { json: { paths: [...paths] } });
  for (const [p, url] of Object.entries(urls)) links.set(p, { url, until: Date.now() + (expiresIn - 60) * 1000 });
  return urls;
}
async function signedUrl(path: string): Promise<string | null> {
  const hit = links.get(path);
  if (hit && hit.until > Date.now()) return hit.url;
  if (!batch || batch.paths.size >= 200) { const paths = new Set<string>(); batch = { paths, done: fetchLinks(paths) }; }
  batch.paths.add(path);
  return (await batch.done)[path] ?? null;
}
