/**
 * Database access. `withUser` runs a transaction as that person's database role, so row level security decides what is visible,
 * in Supabase and in the local PGlite database alike. `systemTx` bypasses it: only for sessions, jobs, media rows and cron.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { backendMode, supabaseConfig } from "../config";
import { migrationNames, openLocal } from "./local";

export type Row = Record<string, unknown>;
export type Q = <T = Row>(sql: string, params?: Param[]) => Promise<T[]>;
export type Param = string | number | boolean | null;
export interface Driver { tx<T>(fn: (q: Q) => Promise<T>): Promise<T>; close(): Promise<void> }

// Next may load this module more than once in one process; the database must be opened once.
const shared = globalThis as typeof globalThis & { __formeDb?: Promise<Driver>; __formeDbFiles?: string };

async function openSupabase(url: string): Promise<Driver> {
  const { default: postgres } = await import("postgres");
  // The transaction pooler gives every transaction another connection, so nothing may be prepared.
  const sql = postgres(url, { prepare: false, max: 4, idle_timeout: 20, connect_timeout: 10, onnotice: () => {} });
  return {
    tx: <T>(fn: (q: Q) => Promise<T>) => sql.begin((t) => fn(async <R>(text: string, params: Param[] = []) => [...(await t.unsafe(text, params))] as R[])) as Promise<T>,
    close: () => sql.end({ timeout: 5 }),
  };
}

function driver(): Promise<Driver> {
  const mode = backendMode(), files = mode === "local" && process.env.NODE_ENV === "development" ? migrationNames().join() : "";
  if (!shared.__formeDb || shared.__formeDbFiles !== files) {
    // In development a new migration reopens the local database, so nobody has to restart the server.
    const old = shared.__formeDb;
    shared.__formeDbFiles = files;
    const opening = mode === "supabase" ? openSupabase(supabaseConfig()!.databaseUrl) : (async () => { await (await old?.catch(() => null))?.close(); return openLocal(); })();
    shared.__formeDb = opening;
    opening.catch(() => { if (shared.__formeDb === opening) shared.__formeDb = undefined; });
  }
  return shared.__formeDb;
}
export async function closeDb(): Promise<void> {
  const open = shared.__formeDb;
  shared.__formeDb = undefined;
  await (await open?.catch(() => null))?.close();
}

const inside = new AsyncLocalStorage<true>();
async function run<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  // PGlite has one connection, so a second transaction inside the first would wait forever.
  if (inside.getStore()) throw new Error("Database transactions must not be nested.");
  const db = await driver();
  return inside.run(true, () => db.tx((q) => fn((sql, params = []) => q(sql, params.map((p) => (typeof p === "string" ? clean(p) : p))))));
}

/** Unrestricted. Every query in it must filter by owner itself. */
export const systemTx = <T>(fn: (q: Q) => Promise<T>): Promise<T> => run(fn);

/** Everything in `fn` runs as this person, or as an anonymous visitor for null. */
export const withUser = <T>(userId: string | null, fn: (q: Q) => Promise<T>): Promise<T> => run(async (q) => {
  const role = userId ? "authenticated" : "anon";
  await q("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify(userId ? { sub: userId, role } : { role }), userId ?? ""]);
  await q(`set local role ${role}`);
  return fn(q);
});

/** Postgres text holds neither NUL nor half of a surrogate pair. */
const clean = (s: string) => s.replaceAll("\0", "").toWellFormed();
/** For `$1::text::jsonb`. The cast through text makes both drivers treat it the same way. */
export const json = (value: unknown) => JSON.stringify(value, (_, v: unknown) => (typeof v === "string" ? clean(v) : v)) ?? "null";
