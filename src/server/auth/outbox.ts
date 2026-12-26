/** Mail of the local accounts: files in <data folder>/mail instead of real messages. Nothing here exists beside Supabase or on a hosted site. */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { backendMode, localDir } from "../config";
import { notFound } from "../security";

export interface LocalMail { to: string; kind: "email" | "recovery" | "exists"; subject: string; /** Missing in "exists". */ link?: string; at: string }
const DAY = 86_400_000;
const folder = () => { if (backendMode() !== "local") throw notFound(); return path.join(path.resolve(/* turbopackIgnore: true */ localDir()), "mail"); };

export async function putMail(m: LocalMail): Promise<void> {
  const dir = folder();
  await mkdir(dir, { recursive: true });
  for (const f of await readdir(dir)) if (Date.now() - (await stat(path.join(dir, f)).catch(() => ({ mtimeMs: Date.now() }))).mtimeMs > DAY) await rm(path.join(dir, f), { force: true });
  await writeFile(path.join(dir, `${Date.now()}-${randomBytes(6).toString("hex")}.json`), JSON.stringify(m, null, 1));
}
/** Newest first. */
export async function readMail(to: string): Promise<LocalMail[]> {
  const dir = folder(), names = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse();
  const all = await Promise.all(names.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8")) as LocalMail));
  return all.filter((m) => m.to.toLowerCase() === to.toLowerCase());
}
