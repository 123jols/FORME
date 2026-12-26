"use client";
import { createStore as idbStore, promisifyRequest, type UseStore } from "idb-keyval";
import { create, type StoreApi } from "zustand";
import type { Parsed } from "./schema";

/**
 * Guest persistence. Rules:
 *  - nothing is written until the saved value has been read, so defaults can never overwrite a person's data
 *  - a value from a newer app version is left alone and the session becomes read-only
 *  - a value that fails validation is copied aside before anything replaces it
 *  - storage belongs to one person: a page that holds somebody else's data writes nothing and loads again
 */
let kv: UseStore | undefined;
const db = () => (kv ??= idbStore("forme", "state"));

/**
 * Whose data this is. `user` comes from the note lib/sync keeps about the last sync, the same one its own check reads; null for a guest.
 * `owner` is new after every erase and missing before the first, so two guests after one another are told apart as well.
 */
interface Holder { owner: string | null; user: string | null }
const OWNER = "owner", SYNC_NOTE = "sync";
/** What the memory of this page belongs to. */
let held: Holder | undefined, gone = false;
/** Thrown when the storage is somebody else's now; any other error means it is blocked or full. */
export class SomebodyElses extends Error {}
/** Signing in or deleting the account keeps the data in this browser, so only an erase or another account makes it somebody else's. */
const foreign = (mine: Holder, now: Holder) => mine.owner !== now.owner || (!!mine.user && !!now.user && mine.user !== now.user);
function leave(): void {
  if (gone) return;
  gone = true;
  if (typeof window !== "undefined") window.location.reload();
}
/** One transaction, so that no erase and no other account can come between the check and `run`. Throws when the storage is somebody else's now. */
async function own<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => Promise<T>): Promise<T> {
  if (gone) throw new SomebodyElses();
  const r = await db()(mode, async (s) => {
    const done = mode === "readonly" ? null : promisifyRequest(s.transaction);
    done?.catch(() => {}); // the failed request reports it already
    const owner: unknown = await promisifyRequest(s.get(OWNER)), note = (await promisifyRequest(s.get(SYNC_NOTE))) as { userId?: string } | undefined;
    const now: Holder = { owner: typeof owner === "string" ? owner : null, user: note?.userId ?? null };
    if (held && foreign(held, now)) return null;
    held = now;
    const value = await run(s);
    await done;
    return { value };
  });
  if (!r) { leave(); throw new SomebodyElses(); }
  return r.value;
}
/** Before a picture is stored, see blobs.ts. */
export const checkOwner = (): Promise<void> => own("readonly", async () => {});

export type PersistStatus = "loading" | "ready" | "unavailable" | "newer-version";
interface StatusState { stores: Record<string, PersistStatus>; recovered: number; writeError: string | null }
export const usePersistStatus = create<StatusState>(() => ({ stores: {}, recovered: 0, writeError: null }));
const report = (key: string, status: PersistStatus) =>
  usePersistStatus.setState((s) => ({ stores: { ...s.stores, [key]: status } }));

/** IndexedDB writes die with the page, so what is still unsaved when it closes goes through localStorage, which is synchronous. */
const PENDING = "forme:pending:";
const pendingKeys = () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(PENDING)); } catch { return []; } };

const TAB = Math.random().toString(36).slice(2);
interface Envelope { v: number; savedAt: string; /** which tab wrote it */ by?: string; /** only on what goes through localStorage: whose it is */ of?: Holder; data: unknown }
const idOf = (e: unknown) => (isEnvelope(e) ? `${e.savedAt} ${e.by ?? ""}` : "");
const isEnvelope = (x: unknown): x is Envelope =>
  typeof x === "object" && x !== null && typeof (x as Envelope).v === "number" && "data" in x;

export interface PersistOptions<S, D extends object> {
  key: string; version: number;
  pick(s: S): D;
  /** Null when the value cannot be used at all. */
  parse(raw: unknown): Parsed<D> | null;
  /** migrations[n] upgrades data from version n to n + 1. */
  migrations?: Record<number, (data: unknown) => unknown>;
  restore(data: D, current: S): Partial<S>;
  /** ms to wait for more changes before writing */ delay?: number;
  /** Adopt changes written by other tabs. */ share?: boolean;
  /** Combines an unsaved change here with one another tab just wrote. Without it, this tab wins. */ merge?(mine: D, theirs: D): D;
}
export interface Persistence { hydrate(): Promise<void>; flush(): Promise<void>; ready(): Promise<void> }

const all: Persistence[] = [];
export const flushAll = () => Promise.all(all.map((p) => p.flush())).then(() => undefined);

export function persistStore<S extends { hydrated: boolean }, D extends object>(store: StoreApi<S>, o: PersistOptions<S, D>): Persistence {
  let started: Promise<void> | null = null;
  let markReady: () => void = () => {};
  const whenReady = new Promise<void>((r) => (markReady = r));
  let writable = false, adopting = false, timer: ReturnType<typeof setTimeout> | null = null, last: D | null = null;
  let writing: Promise<void> = Promise.resolve(), inflight: Envelope | null = null, seen = "";
  let channel: BroadcastChannel | null = null;

  /** Data of an older version, brought up to date. */
  function upgrade(data: unknown, from: number): unknown {
    for (let v = from; v < o.version; v++) data = o.migrations?.[v]?.(data) ?? data;
    return data;
  }
  /** Changes the last page could not finish saving. It may have been the last page of the previous app version. */
  function takePending(): Envelope | null {
    try {
      const text = localStorage.getItem(PENDING + o.key), env: unknown = text && JSON.parse(text);
      // Without a name it is from the version before, which only wrote into storage that was never erased since.
      if (isEnvelope(env) && held && foreign(env.of ?? { owner: null, user: null }, held)) return null;
      return isEnvelope(env) && env.v <= o.version ? { ...env, v: o.version, data: upgrade(env.data, env.v) } : null;
    } catch { return null; }
  }
  const dropPending = () => { try { localStorage.removeItem(PENDING + o.key); } catch { /* storage is blocked */ } };
  function onHide(): void {
    void write();
    if (inflight && !gone) try { localStorage.setItem(PENDING + o.key, JSON.stringify({ ...inflight, of: held })); } catch { /* full or blocked: the normal write may still finish */ }
  }

  async function read(): Promise<{ data: D | null; writable: boolean; savedAt?: string }> {
    const raw: unknown = await own("readonly", (s) => promisifyRequest(s.get(o.key)));
    seen = idOf(raw);
    if (raw === undefined) return { data: null, writable: true };
    if (isEnvelope(raw) && raw.v > o.version) { report(o.key, "newer-version"); return { data: null, writable: false }; }
    let parsed: Parsed<D> | null = null;
    try {
      parsed = o.parse(isEnvelope(raw) ? upgrade(raw.data, raw.v) : upgrade(raw, 0));
    } catch { parsed = null; }
    if (!parsed || parsed.dropped) {
      await own("readwrite", (s) => promisifyRequest(s.put(raw, `${o.key}:backup:${new Date().toISOString()}`)));
      usePersistStatus.setState((s) => ({ recovered: s.recovered + (parsed?.dropped ?? 1) }));
    }
    return { data: parsed?.data ?? null, writable: true, ...(isEnvelope(raw) ? { savedAt: raw.savedAt } : {}) };
  }
  const changed = (a: D | null, b: D) => !a || (Object.keys(b) as (keyof D)[]).some((k) => a[k] !== b[k]);

  function write(): Promise<void> {
    if (timer) { clearTimeout(timer); timer = null; }
    const data = o.pick(store.getState());
    if (!writable || gone || !changed(last, data)) return writing;
    last = data;
    const env: Envelope = { v: o.version, savedAt: new Date().toISOString(), by: TAB, data };
    inflight = env;
    // Decided inside the transaction, because another tab may have written, or moved to a newer version, since we last looked.
    let newer = false, joined: D | null = null;
    const next = (old: unknown): unknown => {
      newer = isEnvelope(old) && old.v > o.version;
      if (newer) return old;
      const theirs = o.merge && isEnvelope(old) && old.v <= o.version && idOf(old) !== seen ? o.parse(upgrade(old.data, old.v))?.data : undefined;
      joined = theirs && o.merge ? o.merge(data, theirs) : null;
      seen = idOf(env);
      return joined ? { ...env, data: joined } : env;
    };
    writing = writing.then(() => own("readwrite", async (s) => { await promisifyRequest(s.put(next(await promisifyRequest(s.get(o.key))), o.key)); })).then(
      () => {
        if (inflight === env) { inflight = null; dropPending(); }
        if (newer) { writable = false; report(o.key, "newer-version"); return; }
        if (joined) adopt(joined);
        channel?.postMessage(o.key);
        if (usePersistStatus.getState().writeError) usePersistStatus.setState({ writeError: null });
      },
      (e: unknown) => {
        if (e instanceof SomebodyElses) { inflight = null; return; }
        last = null; usePersistStatus.setState({ writeError: e instanceof Error ? e.message : "Saving failed" });
      },
    );
    return writing;
  }

  /** Take over what another tab saved, without losing a change that is still waiting here. */
  function adopt(data: D): void {
    const mine = o.pick(store.getState());
    if (timer || changed(last, mine)) {
      if (o.merge) store.setState(o.restore(o.merge(mine, data), store.getState()));
      return;
    }
    adopting = true;
    store.setState(o.restore(data, store.getState()));
    adopting = false;
    last = data;
    // A listener may have answered with a change of its own.
    if (changed(last, o.pick(store.getState()))) timer = setTimeout(() => void write(), o.delay ?? 0);
  }

  const api: Persistence = {
    ready: () => whenReady,
    flush: write,
    hydrate: () => (started ??= (async () => {
      let rescued = false;
      report(o.key, "loading");
      try {
        const r = await read(), pending = r.writable ? takePending() : null, late = pending && pending.savedAt !== r.savedAt ? o.parse(pending.data)?.data : undefined;
        writable = r.writable;
        const data = !late ? r.data : !r.data ? late : o.merge ? o.merge(late, r.data) : (pending?.savedAt ?? "") > (r.savedAt ?? "") ? late : r.data;
        store.setState({ ...(data ? o.restore(data, store.getState()) : {}), hydrated: true } as Partial<S>);
        rescued = data !== r.data;
        if (r.writable && !rescued) dropPending();
        if (r.writable) report(o.key, "ready");
      } catch {
        // Private browsing or blocked storage: the app works, and the UI says that nothing will be kept.
        report(o.key, "unavailable");
        store.setState({ hydrated: true } as Partial<S>);
      }
      last = rescued ? null : o.pick(store.getState());
      if (rescued) void write();
      markReady();
      store.subscribe((s) => {
        if (!writable || adopting || !changed(last, o.pick(s))) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => void write(), o.delay ?? 0);
      });
      if (typeof document !== "undefined")
        document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") onHide(); });
      if (typeof window !== "undefined") window.addEventListener("pagehide", onHide);
      if (o.share && typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(`forme:${o.key}`);
        channel.onmessage = async () => {
          const r = await read().catch(() => null);
          if (r?.data) adopt(r.data);
        };
      }
    })()),
  };
  all.push(api);
  return api;
}

/** Remove everything FORME stored in this browser, except image blobs (see blobs.ts). Every page that is open, this one too, stops writing until it is loaded again. */
export async function clearState(): Promise<void> {
  for (const k of pendingKeys()) localStorage.removeItem(k);
  await db()("readwrite", (s) => { s.clear(); s.put(crypto.randomUUID(), OWNER); return promisifyRequest(s.transaction); });
}
