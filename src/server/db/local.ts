import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";
import { localDir } from "../config";
import type { Driver, Param, Q } from "./index";

const SQL_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), "supabase");

/** Real Postgres compiled to WebAssembly, with the same migrations as Supabase. "memory" is used by the tests. */
export async function openLocal(dir = localDir()): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const inMemory = dir === "memory", folder = path.resolve(/* turbopackIgnore: true */ dir, "pg");
  const unlock = inMemory ? () => {} : lock(path.resolve(/* turbopackIgnore: true */ dir));
  try {
    const db = inMemory ? await PGlite.create() : await PGlite.create(folder);
    await migrate((sql) => db.transaction(async (t) => { await t.exec(sql); }), async () => {
      await db.exec("create schema if not exists forme_local; create table if not exists forme_local.migrations (name text primary key, hash text not null)");
      return (await db.query<{ name: string; hash: string }>("select name, hash from forme_local.migrations")).rows;
    });
    return {
      tx: <T>(fn: (q: Q) => Promise<T>) => db.transaction((t) => fn(async <R>(sql: string, params: Param[] = []) => (await t.query<R>(sql, params)).rows)) as Promise<T>,
      close: async () => { await db.close(); unlock(); },
    };
  } catch (e) { unlock(); throw e; }
}

export const migrationNames = () => readdirSync(path.join(SQL_DIR, "migrations")).filter((f) => f.endsWith(".sql")).sort();
async function migrate(exec: (sql: string) => Promise<void>, applied: () => Promise<{ name: string; hash: string }[]>): Promise<void> {
  const done = new Map((await applied()).map((r) => [r.name, r.hash]));
  const files = ["local/bootstrap.sql", "local/accounts.sql", ...migrationNames().map((f) => `migrations/${f}`)];
  for (const name of files) {
    const sql = readFileSync(path.join(SQL_DIR, name), "utf8").replaceAll("\r\n", "\n"), hash = createHash("sha256").update(sql).digest("hex");
    if (done.get(name) === hash) continue;
    if (done.has(name)) throw new Error(`${name} changed after it was applied to the local database. Add a new migration, or delete the local data folder to start over.`);
    await exec(`${sql}\n;insert into forme_local.migrations (name, hash) values ('${name}', '${hash}');`);
  }
}

/** Two processes writing to one PGlite folder destroy it. */
function lock(dir: string): () => void {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "pg.lock");
  for (let attempt = 0; ; attempt++) {
    try { writeFileSync(file, String(process.pid), { flag: "wx" }); break; } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST" || attempt > 1) throw e;
      const pid = Number(readFileSync(file, "utf8"));
      if (pid && pid !== process.pid && alive(pid)) throw new Error(`The local database is in use by process ${pid}. Stop it, or set FORME_DATA_DIR to another folder.`);
      rmSync(file, { force: true });
    }
  }
  const unlock = () => { try { if (readFileSync(file, "utf8") === String(process.pid)) rmSync(file, { force: true }); } catch { /* already gone */ } };
  process.once("exit", unlock);
  return unlock;
}
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };
