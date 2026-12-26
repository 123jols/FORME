import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, systemTx, withUser } from "@/server/db";
import { rateLimit } from "@/server/security";

/** Tables anyone may read, by their own policy. A new public table must be added here on purpose. */
const WORLD_READABLE = ["comments", "garment_assets", "garment_materials", "garment_variants", "garments", "materials", "poll_options", "posts", "profiles"];
const ana = randomUUID(), ben = randomUUID();

beforeAll(async () => {
  vi.stubEnv("FORME_DATA_DIR", "memory");
  await systemTx((q) => q("insert into auth.users (id, email, encrypted_password) values ($1, 'ana@example.com', 'x'), ($2, 'ben@example.com', 'x')", [ana, ben]));
}, 90_000);
afterAll(closeDb);

const tables = () => systemTx((q) => q<{ name: string; rls: boolean; owned: boolean; anon: boolean; person: boolean }>(`
  select c.relname as name, c.relrowsecurity as rls,
    exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'user_id') as owned,
    has_any_column_privilege('anon', c.oid, 'select, insert, update') or has_table_privilege('anon', c.oid, 'delete') as anon,
    has_any_column_privilege('authenticated', c.oid, 'select') as person
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' order by 1`));

describe("database rules", () => {
  it("protects every table with row level security", async () => {
    const all = await tables();
    expect(all.length).toBeGreaterThan(30);
    expect(all.filter((t) => !t.rls).map((t) => t.name)).toEqual([]);
  });
  it("opens only the listed tables to visitors, and nothing for writing", async () => {
    expect((await tables()).filter((t) => t.anon).map((t) => t.name)).toEqual(WORLD_READABLE);
    const writable = await systemTx((q) => q(`select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
      and (has_any_column_privilege('anon', c.oid, 'insert, update') or has_table_privilege('anon', c.oid, 'delete, truncate'))`));
    expect(writable).toEqual([]);
  });
  it("keeps the internal schema closed", async () => {
    const open = await systemTx((q) => q(`select c.relname from pg_class c where c.relnamespace = 'app_private'::regnamespace and c.relkind = 'r'
      and (has_table_privilege('anon', c.oid, 'select, insert, update, delete') or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))`));
    expect(open).toEqual([]);
    for (const user of [null, ana]) await expect(withUser(user, (q) => q("select * from app_private.hit_rate_limit('x', 1)"))).rejects.toThrow(/permission denied/);
    await expect(withUser(ana, (q) => q("select * from auth.users"))).rejects.toThrow(/permission denied/);
    await expect(withUser(ana, (q) => q("select app_private.moderate('post', $1::uuid, 'approve', null)", [ben]))).rejects.toThrow(/not a moderator|permission denied/);
  });

  it("shows a person none of another person's rows, in every table with an owner", async () => {
    // Real rows in the tables that hold the most sensitive data.
    await systemTx(async (q) => {
      await q("insert into public.body_profiles (user_id, id, name, silhouette, finish, updated_at) values ($1, 'p1', 'Me', 'regular', 'porcelain', now())", [ana]);
      await q("insert into public.body_measurements (user_id, profile_id, key, value, overridden) values ($1, 'p1', 'weight', 63, true)", [ana])
        .catch(async () => { throw new Error("body_measurements changed: update this test"); });
      await q("insert into public.media (user_id, path, kind, mime, bytes, width, height) values ($1::uuid, $1::text || '/closet/a.webp', 'closet', 'image/webp', 1, 1, 1)", [ana]);
      await q("insert into public.generation_jobs (user_id, kind, provider) values ($1, 'analyze', 'local')", [ana]);
      await q("insert into public.share_links (user_id, token_hash, kind, target_id, expires_at) values ($1, 'hash', 'look', 'l1', now() + interval '1 day')", [ana]);
    });
    const mine = (await tables()).filter((t) => t.owned && t.person && !WORLD_READABLE.includes(t.name)).map((t) => t.name);
    expect(mine).toEqual(expect.arrayContaining(["body_profiles", "body_measurements", "media", "generation_jobs", "share_links", "closet_items", "user_settings"]));
    for (const table of mine) {
      for (const other of [ben, null]) {
        const count = () => withUser(other, (q) => q<{ n: number }>(`select count(user_id)::int as n from public.${table} where user_id = $1`, [ana]));
        if (other) expect((await count())[0].n, table).toBe(0);
        else await expect(count(), table).rejects.toThrow(/permission denied/);
      }
    }
    expect((await withUser(ana, (q) => q("select key from public.body_measurements")))).toHaveLength(1);
  });
  it("lets nobody write into another person's tables", async () => {
    const refused = /permission denied|row-level security/;
    await expect(withUser(ben, (q) => q("insert into public.body_profiles (user_id, id, name, silhouette, finish, updated_at) values ($1, 'x', 'x', 'regular', 'porcelain', now())", [ana]))).rejects.toThrow(refused);
    await expect(withUser(ben, (q) => q("insert into public.media (user_id, path, kind, mime, bytes, width, height) values ($1::uuid, $1::text || '/closet/b.webp', 'closet', 'image/webp', 1, 1, 1)", [ben]))).rejects.toThrow(refused);
    await expect(withUser(ben, (q) => q("update public.posts set status = 'approved'"))).rejects.toThrow(refused);
    await expect(withUser(ben, (q) => q("select token_hash from public.share_links"))).rejects.toThrow(refused);
    expect(await withUser(ben, (q) => q("update public.body_profiles set name = 'mine' returning id"))).toEqual([]);
    expect(await withUser(ben, (q) => q("delete from public.body_profiles returning id"))).toEqual([]);
    expect(await withUser(ben, (q) => q("select user_id from public.profiles where user_id = $1", [ana]))).toEqual([]);
  });

  it("keeps the chosen mannequin, styles and signup progress to their owner, and progress small", async () => {
    await systemTx(async (q) => {
      for (const id of [ana, ben]) await q("insert into public.user_settings (user_id) values ($1) on conflict do nothing", [id]);
      await q("update public.user_settings set onboarding = '{\"step\": 4}', styles = '[\"tropical\"]', custom_styles = '[\"mine\"]' where user_id = $1", [ana]);
      await q("update public.body_profiles set model = 'female', look_ids = array['l1'], camera = '{}' where user_id = $1", [ana]);
    });
    expect(await withUser(ben, (q) => q("select onboarding, styles, custom_styles from public.user_settings where user_id = $1", [ana]))).toEqual([]);
    expect(await withUser(ben, (q) => q("select model, look_ids, camera from public.body_profiles"))).toEqual([]);
    expect(await withUser(ben, (q) => q("update public.user_settings set onboarding = '{\"step\": 1}' where user_id = $1 returning user_id", [ana]))).toEqual([]);
    await expect(withUser(ben, (q) => q("update public.user_settings set user_id = $1 where user_id = $2", [ana, ben]))).rejects.toThrow(/row-level security|duplicate key/);
    await expect(withUser(null, (q) => q("select onboarding from public.user_settings"))).rejects.toThrow(/permission denied/);
    await expect(withUser(ben, (q) => q("update public.user_settings set onboarding = jsonb_build_object('step', repeat('x', 1000)) where user_id = $1", [ben]))).rejects.toThrow(/check constraint/);
    for (const user of [null, ana]) for (const table of ["local_links", "local_sessions"]) await expect(withUser(user, (q) => q(`select * from auth.${table}`))).rejects.toThrow(/permission denied/);
  });

  it("counts rate limits in the database, across requests", async () => {
    const limit = { limit: 2, windowSec: 60 }, hit = () => rateLimit("database:test", limit).then(() => 200, (e: { status: number }) => e.status);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect([await hit(), await hit(), await hit()]).toEqual([200, 200, 429]);
    expect(errors).not.toHaveBeenCalled();
    const [{ key, hits }] = await systemTx((q) => q<{ key: string; hits: number }>("select key, hits from app_private.rate_limits"));
    expect([key.includes("database"), hits]).toEqual([false, 3]);
  });
});
