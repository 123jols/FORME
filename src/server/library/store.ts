import type { Q } from "../db";
import { json } from "../db";
import { HttpError } from "../security";
import { decode, encode, ENTITIES, KINDS, type Kind, type KindMap } from "./entities";

type Raw = Record<string, unknown>;
export interface Loaded<K extends Kind = Kind> { kind: K; id: string; rev: number; record: KindMap[K] }
const idList = "(select jsonb_array_elements_text($1::text::jsonb))";
const row = (kind: Kind) => { const c = ENTITIES[kind].child; return `to_jsonb(t)${c ? ` || ${c.read}` : ""}`; };

/** The rows are the caller's own, by row level security. */
export async function load<K extends Kind>(q: Q, kind: K, where = "true", params: (string | number)[] = [], order = "t.updated_at desc", limit = 10_000): Promise<Loaded<K>[]> {
  const rows = await q<{ r: Raw; rev: number }>(
    `select ${row(kind)} as r, t.rev::float8 as rev from public.${ENTITIES[kind].table} t where t.user_id = auth.uid() and (${where}) order by ${order} limit ${limit}`, params);
  return rows.map(({ r, rev }) => ({ kind, id: String(r.id), rev, record: decode(kind, r) as unknown as KindMap[K] }));
}
export const loadOne = async <K extends Kind>(q: Q, kind: K, id: string) => (await load(q, kind, "t.id = $1", [id], "t.id", 1))[0]?.record ?? null;

const stable = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
const sameContent = (a: object, b: object) => {
  const strip = (r: object) => { const { overrides, ...rest } = r as Raw; return stable({ ...rest, updatedAt: null, ...(Array.isArray(overrides) ? { overrides: [...overrides].sort() } : {}) }); };
  return strip(a) === strip(b);
};
/** The untouched default body carries the epoch. */
const untouched = (at: string) => at.startsWith("1970");

export interface SaveResult { /** ids that are now stored as sent */ saved: string[]; /** ids that could not be stored */ rejected: string[]; conflicts: number }

/**
 * Newest edit wins. `knownRev` is the last number this device has seen: a stored row above it was changed somewhere else meanwhile,
 * so whichever copy loses is kept as a version. Repeating a call changes nothing.
 */
export async function save(q: Q, userId: string, kind: Kind, inputs: unknown[], knownRev = Number.MAX_SAFE_INTEGER): Promise<SaveResult> {
  const e = ENTITIES[kind], rejected: string[] = [], byId = new Map<string, Raw & { id: string; updated_at: string }>();
  for (const input of inputs) {
    const r = encode(kind, input, userId);
    if (r) { const twin = byId.get(r.id); if (!twin || twin.updated_at < r.updated_at) byId.set(r.id, r); }
    else rejected.push(String((input as Raw | null)?.id ?? ""));
  }
  const rows = [...byId.values()];
  if (!rows.length) return { saved: [], rejected, conflicts: 0 };
  const data = json(rows), wanted = json(rows.map((r) => r.id));

  let conflicts = 0;
  if (kind !== "versions" && kind !== "wears") {
    for (const s of await load(q, kind, `t.id in ${idList} and t.rev > $2`, [wanted, knownRev])) {
      const mine = byId.get(s.id)!, theirs = s.record as unknown as Raw, at = String(theirs.updatedAt ?? theirs.createdAt);
      const incoming = decode(kind, mine);
      if (at === mine.updated_at || untouched(at) || untouched(mine.updated_at) || sameContent(incoming, theirs)) continue;
      conflicts += await keepLoser(q, kind, s.id, at > mine.updated_at ? incoming : theirs, at > mine.updated_at ? mine.updated_at : at);
    }
  }

  const names = Object.keys(e.columns), image = e.image?.[0];
  const pick = (c: string) => (c === image ? `(select m.path from public.media m where m.user_id = auth.uid() and m.path = x.${c})` : `x.${c}`);
  // A picture may follow its record later, without a new edit.
  const late = image ? ` or (t.updated_at = excluded.updated_at and t.${image} is null and excluded.${image} is not null)` : "";
  const lateToo = e.pictures ? ` or (t.updated_at = excluded.updated_at and (select count(*) from public.${e.child!.table} i where i.user_id = t.user_id and i.${e.child!.parent} = t.id)
    < (select jsonb_array_length(p.pictures) from jsonb_to_recordset($1::text::jsonb) as p(id text, pictures jsonb) where p.id = t.id))` : "";
  const done = await q<{ id: string }>(
    `insert into public.${e.table} as t (user_id, id, ${names.join(", ")}, updated_at)
     select auth.uid(), x.id, ${names.map(pick).join(", ")}, x.updated_at
     from jsonb_to_recordset($1::text::jsonb) as x(id text, ${names.map((c) => `${c} ${e.columns[c]}`).join(", ")}, updated_at timestamptz)
     where not exists (select 1 from public.tombstones d where d.user_id = auth.uid() and d.record_id = x.id and d.updated_at >= x.updated_at)
     on conflict (user_id, id) do update set ${names.map((c) => `${c} = excluded.${c}`).join(", ")}, updated_at = excluded.updated_at where t.updated_at < excluded.updated_at${late}${lateToo}
     returning t.id`, [data]);
  const saved = done.map((r) => r.id);
  if (e.child && saved.length) {
    await q(`delete from public.${e.child.table} where user_id = auth.uid() and ${e.child.parent} in ${idList}`, [json(saved)]);
    await q(e.child.insert, [data, json(saved)]);
  }
  const [{ n }] = await q<{ n: number }>(`select count(*)::int as n from public.${e.table} where user_id = auth.uid()`);
  if (n > e.max) throw new HttpError(413, "library_full", `An account can hold up to ${e.max} ${kind}.`);
  return { saved, rejected, conflicts };
}

async function keepLoser(q: Q, kind: Kind, id: string, loser: Raw, at: string): Promise<number> {
  if (kind !== "looks") {
    const r = await q("insert into public.record_versions (user_id, kind, record_id, record_at, data) values (auth.uid(), $1, $2, $3::text::timestamptz, $4::text::jsonb) on conflict do nothing returning 1 as n", [kind, id, at, json(loser)]);
    return r.length;
  }
  const outfit = Object.fromEntries(Object.entries(loser).filter(([k]) => !["scene", "lighting", "camera", "thumb", "favorite", "source", "bodyProfileId"].includes(k)));
  const r = await q(
    `insert into public.outfit_versions (user_id, id, outfit_id, label, outfit, created_at, updated_at)
     values (auth.uid(), $1, $2, 'Other copy, kept by sync', $3::text::jsonb, $4::text::timestamptz, $4::text::timestamptz) on conflict do nothing returning 1 as n`,
    [`kept-${id}-${Date.parse(at).toString(36)}`.slice(0, 120), id, json(outfit), at]);
  return r.length;
}

/** Deletes and remembers it. A record edited after `at` stays. */
export async function remove(q: Q, deleted: Record<string, string>): Promise<void> {
  const list = Object.entries(deleted).map(([id, at]) => ({ id, at }));
  if (!list.length) return;
  const data = json(list), records = "jsonb_to_recordset($1::text::jsonb) as x(id text, at timestamptz)";
  await q(`insert into public.tombstones as t (user_id, record_id, updated_at) select auth.uid(), x.id, x.at from ${records}
    on conflict (user_id, record_id) do update set updated_at = excluded.updated_at where t.updated_at < excluded.updated_at`, [data]);
  for (const k of KINDS) await q(`delete from public.${ENTITIES[k].table} t using ${records} where t.user_id = auth.uid() and t.id = x.id and t.updated_at <= x.at`, [data]);
}
