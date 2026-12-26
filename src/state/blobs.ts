"use client";
import { createStore as idbStore, get, set, del, clear, keys, type UseStore } from "idb-keyval";
import { useEffect, useState } from "react";
import type { BlobRef } from "@/contracts";
import { newId } from "@/lib/id";
import { checkOwner } from "./persist";

let store: UseStore | undefined;
const db = () => (store ??= idbStore("forme-blobs", "blobs"));

/** Bytes and type are kept separately because some browsers lose Blobs stored in IndexedDB. */
interface Stored { type: string; bytes: ArrayBuffer }

export async function putBlob(blob: Blob, key = newId("img")): Promise<BlobRef> {
  const bytes = await blob.arrayBuffer();
  await checkOwner();
  await set(key, { type: blob.type, bytes } satisfies Stored, db());
  return { kind: "idb", key };
}
export async function readBlob(key: string): Promise<Blob | undefined> {
  const v = await get<Stored>(key, db());
  return v && new Blob([v.bytes], { type: v.type });
}
export async function deleteBlob(ref: BlobRef | undefined): Promise<void> {
  if (ref?.kind === "idb") await del(ref.key, db());
}
export const clearBlobs = () => clear(db());
/** newId puts the creation time first: `img-<8 base36 chars><random>`. */
const madeAt = (key: string) => parseInt(key.slice(key.lastIndexOf("-") + 1).slice(0, 8), 36) || 0;
/** Delete images nothing refers to any more. Recent ones stay, because an import may still be in progress. */
export async function pruneBlobs(used: Iterable<string>, olderThanMs = 0): Promise<number> {
  const keep = new Set(used), before = Date.now() - olderThanMs;
  const drop = (await keys<string>(db())).filter((k) => !keep.has(k) && madeAt(k) <= before);
  await Promise.all(drop.map((k) => del(k, db())));
  return drop.length;
}

type RemoteResolver = (path: string) => Promise<string | null>;
let remote: RemoteResolver = async () => null;
/** The sync layer registers how a private storage path becomes a signed URL. */
export const setRemoteResolver = (r: RemoteResolver) => { remote = r; };

/** The picture itself, from this device or through the signed address of a synced one. undefined when it is gone; throws when it cannot be reached or was aborted. */
export async function loadBlob(ref: BlobRef, signal?: AbortSignal): Promise<Blob | undefined> {
  if (ref.kind === "idb") { const b = await readBlob(ref.key); signal?.throwIfAborted(); return b; }
  const url = await remote(ref.path);
  signal?.throwIfAborted();
  if (!url) return undefined;
  const r = await fetch(url, { signal });
  if (r.status === 404 || r.status === 410) return undefined;
  if (!r.ok) throw new Error("The picture could not be loaded.");
  return r.blob();
}

/** Object URL (revoked on unmount) or signed URL. null while loading, when missing, or when there is no image. */
export function useBlobUrl(ref: BlobRef | undefined): string | null {
  const id = ref ? (ref.kind === "idb" ? `i:${ref.key}` : `r:${ref.path}`) : null;
  const [state, setState] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    let live = true, made: string | null = null;
    const rest = id.slice(2);
    const load = id[0] === "i" ? readBlob(rest).then((b) => (b && live ? (made = URL.createObjectURL(b)) : null)) : remote(rest);
    load.then((url) => { if (live && url) setState({ id, url }); }, () => {});
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [id]);
  return state && state.id === id ? state.url : null;
}
