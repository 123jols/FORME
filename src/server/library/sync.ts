import { isoTime, type SyncRequest, type SyncResponse, type SyncSettings, type SyncTaste } from "@/lib/sync/protocol";
import type { Outfit, WardrobeLayout } from "@/contracts";
import { json, type Q } from "../db";
import { KINDS } from "./entities";
import { load, remove, save } from "./store";

const PAGE = 500;

/** Runs as the person, in one transaction: either all of a request is stored or nothing. */
export async function sync(q: Q, userId: string, r: SyncRequest): Promise<SyncResponse> {
  await lock(q);
  const rejected: string[] = [];
  let conflicts = 0;
  if (r.restored.length) await q("delete from public.tombstones where user_id = auth.uid() and record_id in (select jsonb_array_elements_text($1::text::jsonb))", [json(r.restored)]);
  await remove(q, Object.fromEntries(Object.entries(r.deleted).flatMap(([id, at]) => { const t = isoTime(at); return t ? [[id, t]] : []; })));
  for (const kind of KINDS) {
    const list = r.records[kind];
    if (!list?.length) continue;
    const done = await save(q, userId, kind, list, r.cursor);
    rejected.push(...done.rejected);
    conflicts += done.conflicts;
  }
  await saveTaste(q, r.taste);
  const settingsAccepted = !r.settings || (await saveSettings(q, r.settings, r.cursor));
  const base = { rejected, conflicts, settingsAccepted };
  return r.pull ? { ...(await pull(q, r.cursor)), ...base } : { cursor: r.cursor, more: false, records: {}, deleted: {}, taste: [], ...base };
}
export async function lock(q: Q): Promise<number> {
  const [row] = await q<{ rev: number }>("select app_private.lock_sync()::float8 as rev");
  return row?.rev ?? 0;
}

/** Everything that changed after `cursor`, oldest first, in pages. */
async function pull(q: Q, cursor: number): Promise<Omit<SyncResponse, "rejected" | "conflicts" | "settingsAccepted">> {
  const now = await lock(q);
  const out: Omit<SyncResponse, "rejected" | "conflicts" | "settingsAccepted"> = { cursor: now, more: false, records: {}, deleted: {}, taste: [] };
  const found: { rev: number; add(): void }[] = [];
  for (const kind of KINDS)
    for (const row of await load(q, kind, "t.rev > $1", [cursor], "t.rev", PAGE + 1))
      found.push({ rev: row.rev, add: () => { ((out.records[kind] ??= []) as unknown[]).push(row.record); } });
  const gone = await q<{ id: string; at: Date | string; rev: number }>(
    `select record_id as id, updated_at as at, rev::float8 as rev from public.tombstones where user_id = auth.uid() and rev > $1 order by rev limit ${PAGE + 1}`, [cursor]);
  for (const g of gone) found.push({ rev: g.rev, add: () => { out.deleted[g.id] = new Date(g.at).toISOString(); } });
  for (const t of await loadTaste(q, cursor)) found.push({ rev: t.rev, add: () => { out.taste.push(t.event); } });
  const s = await loadSettings(q);
  if (s && s.rev > cursor) found.push({ rev: s.rev, add: () => { out.settings = s.settings; } });
  found.sort((a, b) => a.rev - b.rev);
  if (found.length > PAGE) { found.length = PAGE; out.more = true; out.cursor = found[PAGE - 1].rev; }
  for (const f of found) f.add();
  return out;
}

async function saveTaste(q: Q, events: SyncTaste[]): Promise<void> {
  const rows = new Map<string, object>();
  for (const e of events) {
    const at = isoTime(e.at);
    if (at && (e.verdict === "cleared" || e.outfit)) rows.set(e.lookId.slice(0, 120), { look_id: e.lookId.slice(0, 120), verdict: e.verdict, at, outfit: e.verdict === "cleared" ? null : e.outfit });
  }
  if (!rows.size) return;
  await q(`insert into public.taste_events as t (user_id, look_id, verdict, outfit, updated_at)
    select auth.uid(), x.look_id, x.verdict, nullif(x.outfit, 'null'::jsonb), x.at from jsonb_to_recordset($1::text::jsonb) as x(look_id text, verdict text, outfit jsonb, at timestamptz)
    on conflict (user_id, look_id) do update set verdict = excluded.verdict, outfit = excluded.outfit, updated_at = excluded.updated_at where t.updated_at < excluded.updated_at`, [json([...rows.values()])]);
}
export async function loadTaste(q: Q, cursor = 0, limit = PAGE + 1): Promise<{ rev: number; event: SyncTaste }[]> {
  const rows = await q<{ look_id: string; verdict: SyncTaste["verdict"]; outfit: Outfit | null; at: Date | string; rev: number }>(
    `select look_id, verdict, outfit, updated_at as at, rev::float8 as rev from public.taste_events where user_id = auth.uid() and rev > $1 order by rev limit ${limit}`, [cursor]);
  return rows.map((r) => ({ rev: r.rev, event: { lookId: r.look_id, verdict: r.verdict, at: new Date(r.at).toISOString(), ...(r.outfit ? { outfit: r.outfit } : {}) } }));
}

/** Settings have no history of their own, so a device that has not seen the stored ones must combine them first. */
async function saveSettings(q: Q, s: SyncSettings, cursor: number): Promise<boolean> {
  const [{ rev }] = await q<{ rev: number }>("select rev::float8 as rev from public.user_settings where user_id = auth.uid()");
  if (rev > cursor) return false;
  const p = s.preferences, list = (n: number) => `array(select jsonb_array_elements_text($${n}::text::jsonb))`;
  await q(`update public.user_settings set active_profile_id = $1, liked_colors = ${list(2)}, avoided_colors = ${list(3)}, fits = ${list(4)}, fabrics = ${list(5)}, occasions = ${list(6)},
      notes = $7, style_reset_at = $8::text::timestamptz, collection_order = ${list(9)}, recent = $10::text::jsonb, fit_memory = $11::text::jsonb,
      wearing = coalesce(nullif($12::text::jsonb, 'null'::jsonb), wearing),
      styles = nullif($13::text::jsonb, 'null'::jsonb), custom_styles = nullif($14::text::jsonb, 'null'::jsonb), onboarding = coalesce(nullif($15::text::jsonb, 'null'::jsonb), onboarding) where user_id = auth.uid()`,
    [s.activeProfileId, json(p.likedColors), json(p.avoidedColors), json(p.fits), json(p.fabrics), json(p.occasions), p.notes, isoTime(p.resetAt), json(s.collectionOrder), json(s.recent), json(s.memory), json(s.wearing ?? null),
      json(p.styles ?? null), json(p.customStyles ?? null), json(s.onboarding ?? null)]);
  // A device that never touched the furniture sends none. That must not take the stored one away.
  if (s.layout) {
    const { finish, remindAfterDays, units, updatedAt, preferred } = s.layout;
    await q(`insert into public.wardrobe_layouts (user_id, finish, remind_after_days, updated_at, preferred) values (auth.uid(), $1, $2::int, $3::text::timestamptz, nullif($4::text::jsonb, 'null'::jsonb))
      on conflict (user_id) do update set finish = excluded.finish, remind_after_days = excluded.remind_after_days, updated_at = excluded.updated_at, preferred = excluded.preferred`, [finish, remindAfterDays, isoTime(updatedAt) ?? new Date().toISOString(), json(preferred ?? null)]);
    await q("delete from public.storage_units where user_id = auth.uid()");
    await q(`insert into public.storage_units (user_id, id, position, kind, name, sort_order, capacity, sort)
      select auth.uid(), u.id, e.n, u.kind, u.name, u."order", u.capacity, u.sort from jsonb_array_elements($1::text::jsonb) with ordinality as e(v, n),
        jsonb_to_record(e.v) as u(id text, kind text, name text, "order" double precision, capacity integer, sort text) on conflict (user_id, id) do nothing`, [json(units)]);
  }
  await q("delete from public.favorites where user_id = auth.uid()");
  await q("insert into public.favorites (user_id, garment_id, position) select auth.uid(), v, n from jsonb_array_elements_text($1::text::jsonb) with ordinality as e(v, n)", [json([...new Set(s.favorites)])]);
  return true;
}
export async function loadSettings(q: Q): Promise<{ rev: number; settings: SyncSettings } | null> {
  const [row] = await q<{ s: Record<string, unknown>; favorites: string[]; layout: WardrobeLayout | null; rev: number }>(
    `select to_jsonb(s) as s, s.rev::float8 as rev,
      (select coalesce(jsonb_agg(f.garment_id order by f.position), '[]') from public.favorites f where f.user_id = s.user_id) as favorites,
      (select jsonb_build_object('finish', w.finish, 'remindAfterDays', w.remind_after_days, 'updatedAt', w.updated_at, 'preferred', w.preferred, 'units',
        (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', u.id, 'kind', u.kind, 'name', u.name, 'order', u.sort_order, 'capacity', u.capacity, 'sort', u.sort)) order by u.position), '[]')
          from public.storage_units u where u.user_id = w.user_id)) from public.wardrobe_layouts w where w.user_id = s.user_id) as layout
     from public.user_settings s where s.user_id = auth.uid()`);
  if (!row) return null;
  const s = row.s, resetAt = isoTime(s.style_reset_at);
  return {
    rev: row.rev,
    settings: {
      preferences: {
        likedColors: s.liked_colors, avoidedColors: s.avoided_colors, fits: s.fits, fabrics: s.fabrics, occasions: s.occasions, notes: s.notes, ...(resetAt ? { resetAt } : {}),
        ...(s.styles ? { styles: s.styles } : {}), ...(s.custom_styles ? { customStyles: s.custom_styles } : {}),
      } as SyncSettings["preferences"],
      activeProfileId: s.active_profile_id as string | null, collectionOrder: s.collection_order as string[], favorites: row.favorites,
      recent: s.recent as SyncSettings["recent"], memory: s.fit_memory as SyncSettings["memory"],
      ...(row.layout ? { layout: { ...row.layout, updatedAt: isoTime(row.layout.updatedAt)!, preferred: row.layout.preferred ?? undefined } } : {}),
      ...(s.wearing ? { wearing: s.wearing as Outfit } : {}), ...(s.onboarding ? { onboarding: s.onboarding as SyncSettings["onboarding"] } : {}),
    },
  };
}
