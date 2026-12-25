/**
 * The rules of syncing, without any input or output. A shadow remembers what the server is known to hold; whatever differs from it
 * has to be sent. Newest edit wins, a deletion beats edits made before it, and nothing local is dropped because something is missing.
 */
import type { FitMemory, LibraryData, OutfitVersion, WornCombination } from "@/contracts";
import { nowIso } from "@/lib/id";
import { stamp } from "@/lib/merge";
import { picturesOf, withPictures, type Pictures } from "./images";
import { isoTime, SYNC_KINDS, type SyncKind, type SyncResponse, type SyncSettings, type SyncTaste } from "./protocol";

export interface Snapshot {
  library: LibraryData; versions: OutfitVersion[];
  wardrobe: { favorites: string[]; recent: WornCombination[]; memory: Record<string, FitMemory> };
}
export interface Shadow {
  userId: string; cursor: number;
  /** "<kind>/<id>" -> time of the copy on the server; "x/<id>" for deletions, "t/<look>" for likes. */ stamps: Record<string, string>;
  /** The settings on the server, as stable text. */ settings: string | null;
  /** key of an image in this browser -> its path in private storage */ images: Record<string, string>;
  /** Records the server refused. They stay here. */ rejected: string[];
}
export const newShadow = (userId: string): Shadow => ({ userId, cursor: 0, stamps: {}, settings: null, images: {}, rejected: [] });

type Rec = { id: string; updatedAt?: string; createdAt?: string };
const RECENT = 12, VERSIONS = 200;
const at = (r: Rec) => isoTime(stamp(r)) ?? stamp(r);
const listOf = (s: Snapshot, k: SyncKind): Rec[] => (k === "versions" ? s.versions : s.library[k]);
/** The untouched default body carries the epoch and exists everywhere. */
const isDefault = (r: Rec) => at(r).startsWith("1970");
export const stable = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x);

export const settingsOf = ({ library: l, wardrobe: w }: Snapshot): SyncSettings => ({
  preferences: l.preferences, activeProfileId: l.activeProfileId, collectionOrder: l.collections.map((c) => c.id).slice(0, 1000),
  favorites: w.favorites.slice(0, 2000), recent: w.recent, memory: w.memory, ...(l.layout ? { layout: l.layout } : {}),
});

/** A device whose clock runs behind would edit a record into the past, where no one accepts it. Such edits move just after the copy they changed. */
export function heal(s: Snapshot, shadow: Shadow): Snapshot {
  const library = { ...s.library };
  let changed = false;
  for (const k of ["looks", "collections", "closet", "wishlist", "calendar", "profiles"] as const) {
    const rows = (library[k] as Rec[]).map((r) => {
      const known = shadow.stamps[`${k}/${r.id}`];
      if (!known || at(r) >= known || isDefault(r)) return r;
      changed = true;
      return { ...r, updatedAt: new Date(Date.parse(known) + 1).toISOString() };
    });
    if (rows.some((r, i) => r !== library[k][i])) Object.assign(library, { [k]: rows });
  }
  return changed ? { ...s, library } : s;
}

export interface Changes {
  records: { kind: SyncKind; record: Rec }[]; deleted: Record<string, string>; restored: string[]; taste: SyncTaste[]; settings?: SyncSettings;
  /** Something the server holds is missing here although nobody deleted it, so fetch everything again. */ reload: boolean;
}
export function collect(s: Snapshot, shadow: Shadow, now = nowIso()): Changes {
  const out: Changes = { records: [], deleted: {}, restored: [], taste: [], reload: false }, present = new Set<string>();
  for (const kind of SYNC_KINDS) for (const r of listOf(s, kind)) {
    const key = `${kind}/${r.id}`;
    present.add(key);
    if (shadow.stamps[key] !== at(r) && !(kind === "profiles" && isDefault(r))) out.records.push({ kind, record: r });
    if (shadow.stamps[`x/${r.id}`] && !s.library.deleted[r.id]) out.restored.push(r.id);
  }
  for (const [id, when] of Object.entries(s.library.deleted)) { const t = isoTime(when); if (t && shadow.stamps[`x/${id}`] !== t) out.deleted[id] = t; }

  const taste = new Map<string, SyncTaste>();
  for (const verdict of ["liked", "dismissed"] as const) for (const e of s.library[verdict]) taste.set(e.lookId, { lookId: e.lookId, verdict, at: isoTime(e.at) ?? e.at, outfit: e.outfit });
  for (const t of taste.values()) if (shadow.stamps[`t/${t.lookId}`] !== `${t.verdict}@${t.at}`) out.taste.push(t);

  const lostVersions: string[] = [];
  for (const [key, value] of Object.entries(shadow.stamps)) {
    const cut = key.indexOf("/"), kind = key.slice(0, cut), id = key.slice(cut + 1);
    if (kind === "t") { if (!taste.has(id) && !value.startsWith("cleared")) out.taste.push({ lookId: id, verdict: "cleared", at: now }); }
    else if (kind === "versions") { if (!present.has(key)) lostVersions.push(id); }
    else if (kind !== "x" && !present.has(key) && !s.library.deleted[id]) out.reload = true;
  }
  // Versions have no tombstones. A few missing ones were removed by hand; many at once means that this browser lost its data.
  if (lostVersions.length <= 3) for (const id of lostVersions) out.deleted[id] = now; else out.reload = true;

  const settings = settingsOf(s);
  if (stable(settings) !== shadow.settings) out.settings = settings;
  return out;
}
export const isEmpty = (c: Changes) => !c.records.length && !Object.keys(c.deleted).length && !c.restored.length && !c.taste.length && !c.settings && !c.reload;

/** Two sets of settings that both changed: keep what either side added. */
export function combine(mine: SyncSettings, theirs: SyncSettings, profiles: Rec[]): SyncSettings {
  const uniq = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])], p = mine.preferences, q = theirs.preferences;
  const resetAt = [p.resetAt, q.resetAt].filter((x) => x !== undefined).sort().at(-1);
  const stampOf = (id: string | null) => { const r = profiles.find((x) => x.id === id); return r ? at(r) : ""; };
  const seen = new Set<string>();
  // The furniture is one thing: the newest arrangement wins.
  const layout = mine.layout && (!theirs.layout || (isoTime(mine.layout.updatedAt) ?? "") >= (isoTime(theirs.layout.updatedAt) ?? "")) ? mine.layout : theirs.layout;
  return {
    preferences: {
      likedColors: uniq(p.likedColors, q.likedColors).slice(0, 40), avoidedColors: uniq(p.avoidedColors, q.avoidedColors).slice(0, 40), fits: uniq(p.fits, q.fits), fabrics: uniq(p.fabrics, q.fabrics),
      occasions: uniq(p.occasions, q.occasions), notes: p.notes || q.notes, ...(resetAt ? { resetAt } : {}),
    },
    activeProfileId: stampOf(theirs.activeProfileId) > stampOf(mine.activeProfileId) ? theirs.activeProfileId : mine.activeProfileId,
    collectionOrder: uniq(mine.collectionOrder, theirs.collectionOrder), favorites: uniq(mine.favorites, theirs.favorites), memory: { ...theirs.memory, ...mine.memory },
    recent: [...mine.recent, ...theirs.recent].sort((a, b) => (a.at < b.at ? 1 : -1))
      .filter((c) => { const k = stable(c.items); return !seen.has(k) && !!seen.add(k); }).slice(0, RECENT),
    ...(layout ? { layout } : {}),
  };
}

/** Works an answer into the current state, which may have moved on since the question. */
export function apply(s: Snapshot, shadow: Shadow, r: SyncResponse): { snapshot: Snapshot; shadow: Shadow } {
  const stamps = { ...shadow.stamps }, deleted = { ...s.library.deleted }, library = { ...s.library };
  let versions = s.versions, wardrobe = s.wardrobe;
  const localKey = new Map(Object.entries(shadow.images).map(([key, path]) => [path, key]));
  const get = (k: SyncKind): Rec[] => (k === "versions" ? versions : library[k]);
  const put = (k: SyncKind, rows: Rec[]) => { if (k === "versions") versions = rows as OutfitVersion[]; else Object.assign(library, { [k]: rows }); };

  for (const kind of SYNC_KINDS) {
    const incoming = (r.records[kind] ?? []) as Rec[];
    if (!incoming.length) continue;
    const rows = new Map(get(kind).map((x) => [x.id, x]));
    let added = false;
    for (const raw of incoming) {
      const when = at(raw), mine = rows.get(raw.id), gone = deleted[raw.id];
      const theirs = picturesOf(kind, raw), ours = mine ? picturesOf(kind, mine) : {};
      // Pictures the server has never received. Nobody can have removed them elsewhere, so the record keeps them and stays on the list of things to send.
      const unsent = Object.fromEntries(Object.entries(ours).filter(([role, r]) => !theirs[role as keyof Pictures] && r.kind === "idb" && !shadow.images[r.key])) as Pictures;
      const missing = mine && at(mine) === when && Object.keys(ours).some((role) => !theirs[role as keyof Pictures]);
      if (!missing && !Object.keys(unsent).length) stamps[`${kind}/${raw.id}`] = when;
      if (gone && gone >= when) { if (!shadow.stamps[`x/${raw.id}`]) continue; delete deleted[raw.id]; }
      if (mine && at(mine) >= when) continue;
      // Keep using the copies of the pictures that are already in this browser.
      const pictures: Pictures = { ...unsent };
      for (const [role, ref] of Object.entries(theirs)) { const key = ref.kind === "remote" ? localKey.get(ref.path) : undefined; pictures[role as keyof Pictures] = key ? { kind: "idb", key } : ref; }
      const base = unsent.print ? { ...raw, print: (mine as unknown as { print: unknown }).print } : raw;
      rows.set(raw.id, withPictures(kind, base, pictures));
      added ||= !mine;
    }
    const list = [...rows.values()];
    const newestFirst = kind === "looks" || kind === "closet" || kind === "wishlist";
    if (added && (newestFirst || kind === "versions")) list.sort((a, b) => (newestFirst ? -1 : 1) * ((a.createdAt ?? "") < (b.createdAt ?? "") ? -1 : (a.createdAt ?? "") > (b.createdAt ?? "") ? 1 : 0));
    put(kind, kind === "versions" ? list.slice(-VERSIONS) : list);
    // Older versions than this browser holds stay in the account only.
    if (kind === "versions") for (const v of list.slice(0, -VERSIONS)) delete stamps[`versions/${v.id}`];
  }
  for (const [id, when] of Object.entries(r.deleted)) {
    stamps[`x/${id}`] = when;
    if (!deleted[id] || deleted[id] < when) deleted[id] = when;
    for (const k of SYNC_KINDS) {
      const rows = get(k), mine = rows.find((x) => x.id === id);
      if (mine && at(mine) <= when) put(k, rows.filter((x) => x !== mine));
      if (!mine || at(mine) <= when) delete stamps[`${k}/${id}`];
    }
  }
  for (const t of r.taste) {
    stamps[`t/${t.lookId}`] = `${t.verdict}@${t.at}`;
    const mine = [...library.liked, ...library.dismissed].find((e) => e.lookId === t.lookId);
    if (mine && mine.at >= t.at) continue;
    library.liked = library.liked.filter((e) => e.lookId !== t.lookId);
    library.dismissed = library.dismissed.filter((e) => e.lookId !== t.lookId);
    if (t.verdict !== "cleared" && t.outfit) library[t.verdict] = [...library[t.verdict], { lookId: t.lookId, at: t.at, outfit: t.outfit }].slice(-500);
  }
  if (!library.profiles.length) library.profiles = s.library.profiles;

  let known = shadow.settings;
  if (r.settings && stable(r.settings) !== shadow.settings) {
    const mine = settingsOf({ ...s, library }), dirty = stable(settingsOf(s)) !== shadow.settings;
    const next = dirty ? combine(mine, r.settings, library.profiles) : r.settings, place = new Map(next.collectionOrder.map((id, i) => [id, i]));
    library.preferences = next.preferences;
    if (next.layout) library.layout = next.layout;
    if (next.activeProfileId) library.activeProfileId = next.activeProfileId;
    library.collections = [...library.collections].sort((a, b) => (place.get(a.id) ?? 1e9) - (place.get(b.id) ?? 1e9));
    wardrobe = { favorites: next.favorites, recent: next.recent, memory: next.memory };
    known = stable(r.settings);
  }
  if (!library.profiles.some((p) => p.id === library.activeProfileId)) library.activeProfileId = library.profiles[0].id;
  return { snapshot: { library: { ...library, deleted }, versions, wardrobe }, shadow: { ...shadow, cursor: r.cursor, stamps, settings: known } };
}
