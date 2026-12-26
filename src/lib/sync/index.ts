"use client";
/** Accounts in the browser. Call startAccount() once after hydrateAll(). Guests lose nothing by never signing in. */
import { createStore as idbStore, del, get, set } from "idb-keyval";
import { create } from "zustand";
import type { BlobRef, Outfit } from "@/contracts";
import { eraseLocalData, flushAll, libraryIsEmpty, pickLibrary, readBlob, useLibrary, useStudio, useWardrobe } from "@/state";
import { loadBlob, putBlob, setRemoteResolver } from "@/state/blobs";
import { api, ApiError } from "./api";
import { picturesOf, withPictures } from "./images";
import { newShadow, stable, type Shadow, type Snapshot } from "./diff";
import { runSync, type Local, type Remote, type SyncReport } from "./engine";

export { api, ApiError } from "./api";
export { authMessage } from "./messages";
export type SignInService = "google" | "apple";
export interface AccountUser {
  id: string; email: string; moderator: boolean; /** What the app calls the person; may be empty. */ name: string;
  /** Came through a reset link: ask for a new password without the old one. */ recovering?: boolean; /** Just came from Google or Apple, so the account can be deleted without a password. */ fresh?: boolean;
}
export interface AccountState {
  /** unavailable: this server has no accounts; `message` says why. offline: could not ask yet. */
  status: "unknown" | "guest" | "signed-in" | "unavailable" | "offline"; user: AccountUser | null;
  /** Show a button only for what is listed here. */ services: SignInService[]; message: string | null;
  sync: "idle" | "syncing" | "failed"; syncedAt: string | null; report: SyncReport | null;
  /**
   * Nothing leaves this browser until the person has answered. Show user.email with the question.
   * guest-data: there is work from before signing in. Offer bringGuestData() (add it to the account) or adoptAccountData() (discard it).
   * other-account: this browser holds another account's data. Offer adoptAccountData() or signOut().
   */
  question: "guest-data" | "other-account" | null;
}
export const useAccount = create<AccountState>(() => ({ status: "unknown", user: null, services: [], message: null, sync: "idle", syncedAt: null, report: null, question: null }));

/** Address this browser signed up with, until it is confirmed. Its work then joins without asking again. */
const JOINING = "joining";
const KEY = "sync", db = idbStore("forme", "state");
const readShadow = async () => (await get<Shadow>(KEY, db)) ?? null;
const local: Local = {
  read: () => {
    const { favorites, recent, memory } = useWardrobe.getState();
    return { library: pickLibrary(useLibrary.getState()), versions: useStudio.getState().versions, wardrobe: { favorites, recent, memory }, wearing: useStudio.getState().outfit };
  },
  write: async (s) => { put(s); await flushAll(); },
  readShadow, writeShadow: (s) => set(KEY, s, db), readImage: readBlob,
};
function put({ library, versions, wardrobe, wearing }: Snapshot): void {
  useLibrary.setState({ ...library, layout: library.layout });
  useStudio.setState({ versions });
  useWardrobe.setState(wardrobe);
  if (wearing) dress(wearing);
}
/** Clothes put on elsewhere. One undo step, so what was worn here is not lost. */
function dress(outfit: Outfit): void {
  const s = useStudio.getState();
  if (s.gesture || stable(outfit) === stable(s.outfit)) return;
  const saved = useLibrary.getState().looks.find((l) => l.id === outfit.id);
  useStudio.setState({
    past: [...s.past, { outfit: s.outfit, body: s.body, scene: s.scene, lighting: s.lighting, camera: s.camera }].slice(-100), future: [], selected: null,
    lookId: saved?.id ?? null, source: saved?.source ?? null, dirty: !saved || stable(saved.items) !== stable(outfit.items),
  });
  s.amend(outfit);
}
const remoteFor = (as: string): Remote => ({
  sync: (r) => api("/api/sync", { json: r, as }),
  upload: async (key, kind, image) => {
    try { return await api<{ path: string }>(`/api/uploads?kind=${kind}&key=${encodeURIComponent(key)}`, { body: image, as }); } catch (e) {
      if (e instanceof ApiError && e.status === 429) return "later";
      if (e instanceof ApiError && [400, 413, 415, 422].includes(e.status)) return "refused";
      throw e;
    }
  },
});

const ENDED = "Your session has ended. Sign in again to keep syncing.";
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
      const run = () => runSync(local, remoteFor(user.id), user.id, force);
      // One tab at a time.
      const report = navigator.locks ? await navigator.locks.request("forme-sync", run) : await run();
      useAccount.setState({ sync: "idle", syncedAt: new Date().toISOString(), report, message: null });
      if (report.waiting) later(10 * 60_000);
    } catch (e) {
      const known = e instanceof ApiError;
      if (known && e.code === "other_account") { useAccount.setState({ sync: "idle" }); void refreshAccount(); }
      else if (known && e.status === 401) useAccount.setState({ status: "guest", user: null, sync: "idle", message: ENDED });
      else useAccount.setState({ sync: "failed", message: known ? e.message : "Syncing stopped. Your data is safe in this browser." });
      if (known && e.status !== 401 && e.code !== "other_account") later(Math.max(e.retryAfter * 1000, 60_000));
    }
  })().finally(() => { running = null; if (again) { again = false; later(DELAY, false); } }));
}
function later(ms: number, force = true): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; void syncNow(force); }, ms);
}

const nothingHere = () => { const s = local.read(); return libraryIsEmpty(s.library) && !s.library.layout && !s.library.liked.length && !s.library.dismissed.length && !s.versions.length && !s.wardrobe.favorites.length && !s.wardrobe.recent.length; };
interface Session { available: boolean; reason?: string; services?: SignInService[]; user: AccountUser | null }
/** Asks the server who is signed in. */
export async function refreshAccount(): Promise<void> {
  let s: Session;
  try { s = await api<Session>("/api/auth/session"); } catch (e) {
    // The page came from a host that only hands out files.
    if (e instanceof ApiError && e.status === 404) return useAccount.setState({ status: "unavailable", user: null, message: "This site has no accounts. Everything you make stays in this browser." });
    useAccount.setState((x) => ({ status: x.user ? x.status : "offline" })); return; }
  if (!s.available) return useAccount.setState({ status: "unavailable", user: null, message: s.reason ?? null });
  const shadow = await readShadow().catch(() => null), joining = s.user && !shadow ? await get<string>(JOINING, db).catch(() => undefined) : undefined;
  if (s.user && joining) await del(JOINING, db);
  const question = !s.user || joining === s.user.email.toLowerCase() ? null : shadow ? (shadow.userId === s.user.id ? null : "other-account") : nothingHere() ? null : "guest-data";
  useAccount.setState({ status: s.user ? "signed-in" : "guest", user: s.user, services: s.services ?? [], message: !s.user && shadow ? ENDED : null, question });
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
  await eraseLocalData();
  await local.writeShadow(newShadow(user.id));
  restart();
}
/** The stores still hold the erased person's data, in every open tab. After loading again the page finds what is stored now. */
function restart(): void {
  tabs?.postMessage("restart");
  window.location.reload();
}

let started = false, tabs: BroadcastChannel | null = null;
export function startAccount(): void {
  if (started) return;
  started = true;
  setRemoteResolver(signedUrl);
  if (typeof BroadcastChannel !== "undefined") { tabs = new BroadcastChannel("forme:account"); tabs.onmessage = () => window.location.reload(); }
  void refreshAccount();
  const changed = () => { if (useAccount.getState().user) later(DELAY, false); };
  useLibrary.subscribe(changed);
  useStudio.subscribe((now, before) => { if (now.versions !== before.versions || now.outfit !== before.outfit) changed(); });
  useWardrobe.subscribe((now, before) => { if (now.favorites !== before.favorites || now.recent !== before.recent || now.memory !== before.memory) changed(); });
  window.addEventListener("online", () => void refreshAccount());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    // The link in the mail may have been opened in another tab.
    if (useAccount.getState().status === "guest") void get(JOINING, db).then((waiting) => { if (waiting) void refreshAccount(); });
    const at = useAccount.getState().syncedAt;
    if (at && Date.now() - Date.parse(at) > EVERY) void syncNow();
  });
}

/** Two presses, or an impatient second one, are one request. */
const asked = new Map<string, Promise<unknown>>();
function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  const open = asked.get(key) as Promise<T> | undefined;
  if (open) return open;
  const p = run().finally(() => asked.delete(key));
  asked.set(key, p);
  return p;
}
/**
 * needsConfirmation: a mail is on its way and nobody is signed in yet. Show "Verify email" in any case: whether the address already had an account
 * is only said in the mail. The link signs in when it is opened in this browser; elsewhere the person signs in with the password.
 */
export const signUp = (email: string, password: string, name?: string): Promise<{ needsConfirmation: boolean }> => once("up", async () => {
  // Another account's data in this browser never joins by itself.
  if (!(await readShadow().catch(() => null))) await set(JOINING, email.trim().toLowerCase(), db);
  const r = await api<{ needsConfirmation: boolean }>("/api/auth/sign-up", { json: { email, password, ...(name ? { name } : {}) } });
  if (!r.needsConfirmation) await refreshAccount();
  return r;
});
/** The confirmation mail once more. At most one a minute is really sent. */
export const resendVerification = (email: string): Promise<void> => once("verify", async () => { await api("/api/auth/verify", { json: { email } }); });
/** Always succeeds for a well-formed address, known or not. */
export const requestPasswordReset = (email: string): Promise<void> => once("reset", async () => { await api("/api/auth/password", { json: { email } }); });
/** `current` is left out while user.recovering. Signs out every other device. */
export const setNewPassword = (next: string, current?: string): Promise<void> => once("password", async () => {
  await api("/api/auth/password", { method: "PUT", json: { next, ...(current === undefined ? {} : { current }) }, as: useAccount.getState().user?.id });
  await refreshAccount();
});
/** Leaves the page. Only for what useAccount().services lists. */
export const signInWith = (service: SignInService): Promise<void> => once("service", async () => { window.location.assign((await api<{ url: string }>("/api/auth/service", { json: { service } })).url); });
/** Afterwards look at useAccount().question. */
export const signIn = (email: string, password: string): Promise<void> => once("in", async () => {
  await api("/api/auth/sign-in", { json: { email, password } });
  await refreshAccount();
});
/** The name the app greets with. */
export async function setName(name: string): Promise<void> {
  await api("/api/profile", { method: "PATCH", json: { displayName: name }, as: useAccount.getState().user?.id });
  useAccount.setState((s) => ({ user: s.user && { ...s.user, name: name.trim() } }));
}
/**
 * Once the account holds everything, this browser forgets it and the page loads again, so the next person finds nothing. If something could not
 * be stored it stays, `message` says so, and another account is asked before anything of it moves ("other-account").
 */
export async function signOut(): Promise<void> {
  // A run that began earlier may have missed the last change.
  if (running) await running;
  await syncNow();
  if (timer) { clearTimeout(timer); timer = null; }
  const { sync, report, question, syncedAt } = useAccount.getState();
  const stored = !question && sync === "idle" && !!syncedAt && !!report && !report.waiting && !report.refused && !report.rejected.length;
  await api("/api/auth/sign-out", { method: "POST", json: {} });
  if (stored) { await eraseLocalData(); restart(); }
  useAccount.setState({ status: "guest", user: null, report: null, question: null, message: stored ? null : "You are signed out. Some things are not in your account yet, so they stay in this browser." });
}
/** Pictures that only the account holds come into this browser, so that they outlive it. */
async function keepPictures(): Promise<void> {
  const here = new Map<string, string>();
  for (const kind of ["looks", "closet", "collections"] as const) for (const { id } of local.read().library[kind]) {
    const find = () => local.read().library[kind].find((r) => r.id === id), record = find();
    for (const ref of Object.values(record ? picturesOf(kind, record) : {})) if (ref.kind === "remote" && !here.has(ref.path)) {
      const blob = await loadBlob(ref), kept = blob && (await putBlob(blob));
      if (kept?.kind === "idb") here.set(ref.path, kept.key);
    }
    const now = find();
    if (!now) continue;
    const mine = (r: BlobRef): BlobRef => { const key = r.kind === "remote" ? here.get(r.path) : undefined; return key ? { kind: "idb", key } : r; };
    const old = picturesOf(kind, now), pictures = Object.fromEntries(Object.entries(old).map(([role, r]) => [role, mine(r)]));
    if (Object.keys(old).some((role) => old[role] !== pictures[role]))
      useLibrary.setState((s) => ({ [kind]: (s[kind] as { id: string }[]).map((r) => (r.id === id ? withPictures(kind, r, pictures) : r)) }));
  }
  const shadow = await readShadow();
  if (shadow && here.size) await local.writeShadow({ ...shadow, images: { ...shadow.images, ...Object.fromEntries([...here].map(([path, key]) => [key, path])) } });
  await flushAll();
}
/** Removes the account and everything stored for it. What is in this browser stays, as guest data. No password while user.fresh. */
export async function deleteAccount(password = ""): Promise<void> {
  if (running) await running;
  await keepPictures();
  await api("/api/account", { method: "DELETE", json: { password }, as: useAccount.getState().user?.id });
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
