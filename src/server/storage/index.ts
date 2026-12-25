/** Private image files. Nothing here checks who asks: callers look the row up as the signed-in person first. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { adminClient } from "../auth/supabase";
import { backendMode, localDir } from "../config";
import { isStorageKey, signPath, unavailable } from "../security";

export interface StorageAdapter {
  put(key: string, bytes: Uint8Array, mime: string): Promise<void>;
  read(key: string): Promise<Uint8Array | null>;
  /** Missing files count as removed. */
  remove(keys: string[]): Promise<void>;
  signedUrl(key: string, seconds: number): Promise<string | null>;
}
const BUCKET = "private-media";
const checked = (key: string) => { if (!isStorageKey(key)) throw new Error("Not a storage key."); return key; };
const file = (key: string) => path.join(path.resolve(/* turbopackIgnore: true */ localDir()), "media", ...checked(key).split("/"));

const local: StorageAdapter = {
  async put(key, bytes) { const f = file(key); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, bytes); },
  read: (key) => readFile(file(key)).catch((e: NodeJS.ErrnoException) => { if (e.code === "ENOENT") return null; throw e; }),
  async remove(keys) { for (const k of keys) await rm(file(k), { force: true }); },
  signedUrl: async (key, seconds) => signPath(`/api/media/${checked(key)}`, seconds),
};
const supabase: StorageAdapter = {
  async put(key, bytes, mime) {
    const { error } = await adminClient().storage.from(BUCKET).upload(checked(key), bytes, { contentType: mime, upsert: true, cacheControl: "3600" });
    if (error) throw unavailable("The image could not be stored. Please try again.");
  },
  async read(key) {
    const { data } = await adminClient().storage.from(BUCKET).download(checked(key));
    return data ? new Uint8Array(await data.arrayBuffer()) : null;
  },
  async remove(keys) {
    if (!keys.length) return;
    const { error } = await adminClient().storage.from(BUCKET).remove(keys.map(checked));
    if (error) throw new Error("Storage did not remove the files.");
  },
  async signedUrl(key, seconds) {
    const { data } = await adminClient().storage.from(BUCKET).createSignedUrl(checked(key), seconds);
    return data?.signedUrl ?? null;
  },
};
export const storage = (): StorageAdapter => (backendMode() === "supabase" ? supabase : local);
