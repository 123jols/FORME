/**
 * The rules of syncing, without any input or output. A shadow remembers what the server is known to hold; whatever differs from it
 * has to be sent. Newest edit wins, a deletion beats edits made before it, and nothing local is dropped because something is missing.
 */
import type { ClosetItem, FitMemory, LibraryData, Outfit, OutfitVersion, WornCombination } from "@/contracts";
import { DEFAULT_LOOK } from "@/data/looks";
import { nowIso } from "@/lib/id";
import { stamp } from "@/lib/merge";
import { joinOnboarding } from "@/lib/onboarding";
import { keepShapes, picturesOf, PRODUCT, withPictures, type Pictures } from "./images";
import { isoTime, SYNC_KINDS, type SyncKind, type SyncResponse, type SyncSettings, type SyncTaste } from "./protocol";

export interface Snapshot {
  library: LibraryData; versions: OutfitVersion[];
  wardrobe: { favorites: string[]; recent: WornCombination[]; memory: Record<string, FitMemory> };
  /** On the mannequin now. */ wearing?: Outfit;
}
export interface Shadow {
  userId: string; cursor: number;
  /** "<kind>/<id>" -> time of the copy on the server; "x/<id>" for deletions, "t/<look>" for likes. */ stamps: Record<string, string>;
  /** The settings on the server, as stable text. */ settings: string | null;
  /** key of an image in this browser -> its path in private storage */ images: Record<string, string>;
  /** Records the server refused. They stay here. */ rejected: string[];
  /** Which fields the server stored when this was written, see refill(). */ fields?: number;
}
export const newShadow = (userId: string): Shadow => ({ userId, cursor: 0, stamps: {}, settings: null, images: {}, rejected: [], fields: FIELDS });
const FIELDS = 2;

type Rec = { id: string; updatedAt?: string; createdAt?: string };
const RECENT = 12, VERSIONS = 200;
const at = (r: Rec) => isoTime(stamp(r)) ?? stamp(r);
const listOf = (s: Snapshot, k: SyncKind): Rec[] => (k === "versions" ? s.versions : s.library[k]);
/** The untouched default body carries the epoch and exists everywhere. */
const isDefault = (r: Rec) => at(r).startsWith("1970");
export const stable = (v: unknown): string => JSON.stringify(v, (_, x: unknown) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).filter(([, y]) => y !== undefined).sort(([a], [b]) => (a < b ? -1 : 1))) : x);

export const settingsOf = ({ library: l, wardrobe: w, wearing }: Snapshot): SyncSettings => ({
  preferences: l.preferences, activeProfileId: l.activeProfileId, collectionOrder: l.collections.map((c) => c.id).slice(0, 1000),
  favorites: w.favorites.slice(0, 2000), recent: w.recent, memory: w.memory, ...(l.layout ? { layout: l.layout } : {}), ...(wearing ? { wearing } : {}), ...(l.onboarding ? { onboarding: l.onboarding } : {}),
});

/** Earlier versions sent things without these fields, so the account lacks them. The device that has them sends such a thing once more, as an edit. */
export function refill(s: Snapshot, shadow: Shadow, now = nowIso()): { snapshot: Snapshot; shadow: Shadow } {
  if (shadow.fields === FIELDS) return { snapshot: s, shadow };
  const added = (["status", "product", "inBag", "sample", "rackCategory", "photoCloth", "photoMarks", "measures"] as const satisfies readonly (keyof ClosetItem)[]);
  const { closet, looks } = s.library, sent = (k: SyncKind, id: string) => !!shadow.stamps[`${k}/${id}`];
  return {
    snapshot: { ...s, library: {
      ...s.library, closet: closet.map((c) => (sent("closet", c.id) && added.some((k) => c[k] !== undefined) ? { ...c, updatedAt: now } : c)),
      looks: looks.map((l) => (sent("looks", l.id) && l.view ? { ...l, updatedAt: now } : l)),
    } }, shadow: { ...shadow, fields: FIELDS },
  };
}

/** A test piece exists once per person. Two devices that each hung it up before they met keep the older one; looks follow. */
export function joinSamples(s: Snapshot, now = nowIso()): Snapshot {
  const first = new Map<string, ClosetItem>(), same = new Map<string, string>();
  for (const c of [...s.library.closet].sort((a, b) => (a.createdAt + a.id < b.createdAt + b.id ? -1 : 1))) {
    const kept = c.sample && first.get(c.sample);
    if (kept) same.set(c.id, kept.id); else if (c.sample) first.set(c.sample, c);
  }
  if (!same.size) return s;
  const follow = <O extends Outfit>(o: O, edit: boolean): O => (o.items.some((i) => same.has(i.closetItemId ?? ""))
    ? { ...o, ...(edit ? { updatedAt: now } : {}), items: o.items.map((i) => ({ ...i, ...(i.closetItemId ? { closetItemId: same.get(i.closetItemId) ?? i.closetItemId } : {}) })) } : o);
  const loved = new Set(s.library.closet.filter((c) => c.favorite).map((c) => same.get(c.id) ?? c.id));
  return {
    ...s, ...(s.wearing ? { wearing: follow(s.wearing, false) } : {}), library: {
      ...s.library, looks: s.library.looks.map((l) => follow(l, true)), deleted: { ...s.library.deleted, ...Object.fromEntries([...same.keys()].map((id) => [id, now])) },
      closet: s.library.closet.filter((c) => !same.has(c.id)).map((c) => (c.sample && !c.favorite && loved.has(c.id) ? { ...c, favorite: true, updatedAt: now } : c)),
    },
  };
}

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

/** Whoever changed the clothes since `known` wins, then the newest. On a device that joins, the account's outfit stays: the other one is an undo away. */
function worn(mine: Outfit | undefined, theirs: Outfit | undefined, known: Outfit | undefined): Outfit | undefined {
  if (!mine || !theirs) return mine ?? theirs;
  if (!known) return theirs.id === DEFAULT_LOOK.id && theirs.updatedAt === DEFAULT_LOOK.updatedAt ? mine : theirs;
  const was = stable(known);
  return stable(mine) === was ? theirs : stable(theirs) === was || mine.updatedAt >= theirs.updatedAt ? mine : theirs;
}
/** Two sets of settings that both changed: keep what either side added. `known` is what both started from. */
export function combine(mine: SyncSettings, theirs: SyncSettings, profiles: Rec[], known: SyncSettings | null = null): SyncSettings {
  const onboarding = joinOnboarding(mine.onboarding, theirs.onboarding);
  const wearing = worn(mine.wearing, theirs.wearing, known?.wearing);
  const uniq = <T,>(a: T[], b: T[]) => [...new Set([...a, ...b])], p = mine.preferences, q = theirs.preferences;
  const resetAt = [p.resetAt, q.resetAt].filter((x) => x !== undefined).sort().at(-1);
  const stampOf = (id: string | null) => { const r = profiles.find((x) => x.id === id); return r ? at(r) : ""; };
  const seen = new Set<string>();
  // The furniture is one thing: the newest arrangement wins.
  const layout = mine.layout && (!theirs.layout || (isoTime(mine.layout.updatedAt) ?? "") >= (isoTime(theirs.layout.updatedAt) ?? "")) ? mine.layout : theirs.layout;
  return {
    preferences: {
      likedColors: uniq(p.likedColors, q.likedColors).slice(0, 40), avoidedColors: uniq(p.avoidedColors, q.avoidedColors).slice(0, 40), fits: uniq(p.fits, q.fits), fabrics: uniq(p.fabrics, q.fabrics),
      occasions: uniq(p.occasions, q.occasions), notes: p.notes || q.notes,
      ...(p.styles || q.styles ? { styles: uniq(p.styles ?? [], q.styles ?? []) } : {}), ...(p.customStyles || q.customStyles ? { customStyles: uniq(p.customStyles ?? [], q.customStyles ?? []).slice(0, 20) } : {}), ...(resetAt ? { resetAt } : {}),
    },
    activeProfileId: stampOf(theirs.activeProfileId) > stampOf(mine.activeProfileId) ? theirs.activeProfileId : mine.activeProfileId,
    collectionOrder: uniq(mine.collectionOrder, theirs.collectionOrder), favorites: uniq(mine.favorites, theirs.favorites), memory: { ...theirs.memory, ...mine.memory },
    recent: [...mine.recent, ...theirs.recent].sort((a, b) => (a.at < b.at ? 1 : -1))
      .filter((c) => { const k = stable(c.items); return !seen.has(k) && !!seen.add(k); }).slice(0, RECENT),
    ...(layout ? { layout } : {}), ...(wearing ? { wearing } : {}), ...(onboarding ? { onboarding } : {}),
  };
}

/** Works an answer into the current state, which may have moved on since the question. */
export function apply(s: Snapshot, shadow: Shadow, r: SyncResponse): { snapshot: Snapshot; shadow: Shadow } {
  const stamps = { ...shadow.stamps }, deleted = { ...s.library.deleted }, library = { ...s.library };
  let versions = s.versions, wardrobe = s.wardrobe, wearing = s.wearing;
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
      let next = Object.keys(theirs).filter((role) => role.startsWith(PRODUCT)).length;
      const unsent: Pictures = Object.fromEntries(Object.entries(ours).flatMap(([role, r]) => {
        if (r.kind !== "idb" || shadow.images[r.key]) return [];
        // The seller's pictures are a list, so the ones still to come go to its end.
        return role.startsWith(PRODUCT) ? [[`${PRODUCT}${next++}`, r]] : theirs[role] ? [] : [[role, r]];
      }));
      const missing = mine && at(mine) === when && Object.keys(ours).some((role) => !theirs[role]);
      if (!missing && !Object.keys(unsent).length) stamps[`${kind}/${raw.id}`] = when;
      if (gone && gone >= when) { if (!shadow.stamps[`x/${raw.id}`]) continue; delete deleted[raw.id]; }
      if (mine && at(mine) >= when) continue;
      // Keep using the copies of the pictures that are already in this browser.
      const pictures: Pictures = { ...unsent };
      for (const [role, ref] of Object.entries(theirs)) { const key = ref.kind === "remote" ? localKey.get(ref.path) : undefined; pictures[role] = key ? { kind: "idb", key } : ref; }
      rows.set(raw.id, withPictures(kind, mine && kind === "closet" ? keepShapes(raw, mine, unsent) : raw, pictures));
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
    const next = dirty ? combine(mine, r.settings, library.profiles, shadow.settings === null ? null : JSON.parse(shadow.settings) as SyncSettings) : r.settings, place = new Map(next.collectionOrder.map((id, i) => [id, i]));
    library.preferences = next.preferences;
    if (next.layout) library.layout = next.layout;
    if (next.onboarding) library.onboarding = next.onboarding;
    if (next.activeProfileId) library.activeProfileId = next.activeProfileId;
    library.collections = [...library.collections].sort((a, b) => (place.get(a.id) ?? 1e9) - (place.get(b.id) ?? 1e9));
    wardrobe = { favorites: next.favorites, recent: next.recent, memory: next.memory };
    wearing = next.wearing ?? wearing;
    known = stable(r.settings);
  }
  if (!library.profiles.some((p) => p.id === library.activeProfileId)) library.activeProfileId = library.profiles[0].id;
  return { snapshot: { library: { ...library, deleted }, versions, wardrobe, ...(wearing ? { wearing } : {}) }, shadow: { ...shadow, cursor: r.cursor, stamps, settings: known } };
}
