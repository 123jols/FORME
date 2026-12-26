/** Mail of the local accounts: files in <data folder>/mail instead of real messages. Nothing here exists beside Supabase or on a hosted site. */
import { randomBytes } from "node:crypto";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { backendMode, localDir } from "../config";
import { systemTx, type Q } from "../db";
import { describe, notFound } from "../security";

export interface LocalMail { to: string; kind: "email" | "recovery" | "exists"; subject: string; /** Missing in "exists". */ link?: string; at: string }
/** As long as the links in them work. */
const HOURS = { email: 24, recovery: 1, exists: 1 };
const folder = () => { if (backendMode() !== "local") throw notFound(); return path.join(path.resolve(/* turbopackIgnore: true */ localDir()), "mail"); };

// Shared by every route, each of which may have its own copy of this file.
const shared = globalThis as typeof globalThis & { __formeMail?: Set<Promise<void>> };
const open = (shared.__formeMail ??= new Set());
/**
 * Mail is written after the answer has left, so the time that takes tells nobody whether the address is known. The place in the queue of the
 * database is taken at once: whatever is asked next finds the mail done.
 */
export function besides(job: (q: Q) => Promise<void>): void {
  const p: Promise<void> = systemTx(async (q) => { await new Promise((r) => setTimeout(r, 10)); await job(q); })
    .catch((e: unknown) => console.error("A local mail could not be written.", describe(e))).finally(() => open.delete(p));
  open.add(p);
}
export async function delivered(): Promise<void> { while (open.size) await Promise.all(open); }

/** Every mail that has not run out, newest first. Removes the others. */
async function all(dir: string): Promise<{ file: string; mail: LocalMail }[]> {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(".json")).sort().reverse(), kept: { file: string; mail: LocalMail }[] = [];
  for (const f of names) {
    const file = path.join(dir, f), text = await readFile(file, "utf8").catch(() => null);
    let mail: LocalMail | null = null;
    try { mail = text ? (JSON.parse(text) as LocalMail) : null; } catch { /* half written before a crash */ }
    if (mail && Date.now() - Date.parse(mail.at) < (HOURS[mail.kind] ?? 0) * 3_600_000) kept.push({ file, mail });
    else await rm(file, { force: true });
  }
  return kept;
}
const mine = (to: string) => ({ mail }: { mail: LocalMail }) => mail.to.toLowerCase() === to.toLowerCase();

export async function putMail(m: LocalMail): Promise<void> {
  const dir = folder();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  await all(dir);
  await writeFile(path.join(dir, `${Date.now()}-${randomBytes(6).toString("hex")}.json`), JSON.stringify(m, null, 1), { mode: 0o600 });
}
/** Newest first. */
export async function readMail(to: string): Promise<LocalMail[]> {
  const dir = folder();
  await delivered();
  return (await all(dir)).filter(mine(to)).map((x) => x.mail);
}
export async function dropMail(to: string): Promise<void> {
  const dir = folder();
  await delivered();
  for (const { file } of (await all(dir)).filter(mine(to))) await rm(file, { force: true });
}
