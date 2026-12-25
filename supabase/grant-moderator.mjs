// node supabase/grant-moderator.mjs <email> [--remove]
// Uses DATABASE_URL when it is set, otherwise the local database in .data. While the local server runs, the grant takes
// effect the next time that person signs in; --remove needs the server stopped.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [email, flag] = process.argv.slice(2);
if (!email) { console.error("usage: node supabase/grant-moderator.mjs <email> [--remove]"); process.exit(2); }
const sql = flag === "--remove"
  ? "delete from app_private.moderators where user_id = (select id from auth.users where lower(email) = lower($1)) returning user_id"
  : "insert into app_private.moderators (user_id) select id from auth.users where lower(email) = lower($1) on conflict (user_id) do update set created_at = excluded.created_at returning user_id";
let rows;
if (process.env.DATABASE_URL) {
  const { default: postgres } = await import("postgres");
  const db = postgres(process.env.DATABASE_URL, { prepare: false, max: 1 });
  rows = await db.unsafe(sql, [email]);
  await db.end();
} else {
  const dir = path.resolve(process.env.FORME_DATA_DIR ?? ".data"), lock = path.join(dir, "pg.lock");
  if (!existsSync(path.join(dir, "pg"))) { console.error("There is no local database yet. Create the account in the app first."); process.exit(1); }
  if (existsSync(lock)) {
    let busy = true;
    try { process.kill(Number(readFileSync(lock, "utf8")), 0); } catch (e) { busy = e.code === "EPERM"; }
    if (busy && flag !== "--remove") {
      writeFileSync(path.join(dir, "grant-moderator"), email);
      console.log("The local server is running. The person becomes a moderator the next time they sign in.");
      process.exit(0);
    }
    if (busy) { console.error("The local database is in use. Stop the dev server first."); process.exit(1); }
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const db = await PGlite.create(path.join(dir, "pg"));
  rows = (await db.query(sql, [email])).rows;
  await db.close();
}
console.log(rows.length ? "Done." : "No account has this email.");
process.exit(rows.length ? 0 : 1);
