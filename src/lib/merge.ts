/** Combining two copies of a person's data: guest into account, tab with tab, export file with library. */
import { joinOnboarding } from "./onboarding";
import type { LibraryData } from "@/contracts";

type ListKey = "looks" | "collections" | "closet" | "wishlist" | "calendar" | "wears" | "profiles";
const LISTS: ListKey[] = ["looks", "collections", "closet", "wishlist", "calendar", "wears", "profiles"];
interface Row { id: string; updatedAt?: string; createdAt?: string }
export const stamp = (r: Row) => r.updatedAt ?? r.createdAt ?? "";

/** Newest edit of each record wins. A deletion wins over any edit made before it. `a` keeps its order; new rows of `b` follow. */
export function mergeLibrary(a: LibraryData, b: LibraryData): LibraryData {
  const deleted = { ...a.deleted };
  for (const [id, at] of Object.entries(b.deleted)) if (!deleted[id] || at > deleted[id]) deleted[id] = at;
  function rows<T extends Row>(x: T[], y: T[]): T[] {
    const map = new Map(x.map((r) => [r.id, r]));
    for (const r of y) { const mine = map.get(r.id); if (!mine || stamp(r) > stamp(mine)) map.set(r.id, r); }
    return [...map.values()].filter((r) => !deleted[r.id] || stamp(r) > deleted[r.id]);
  }
  const out = { ...a, deleted } as LibraryData;
  const put = <K extends ListKey>(k: K) => { out[k] = rows<Row>(a[k], b[k]) as LibraryData[K]; };
  LISTS.forEach(put);
  if (!out.profiles.length) out.profiles = a.profiles;
  // An untouched default profile carries the epoch, so it never displaces the body someone set up.
  const active = [a, b].map((d) => out.profiles.find((p) => p.id === d.activeProfileId));
  const best = active[0] && active[1] ? (stamp(active[1]) > stamp(active[0]) ? active[1] : active[0]) : active[0] ?? active[1];
  out.activeProfileId = best?.id ?? out.profiles[0].id;
  const taste = (k: "liked" | "dismissed") => {
    const map = new Map(a[k].map((e) => [e.lookId, e]));
    for (const e of b[k]) { const mine = map.get(e.lookId); if (!mine || e.at > mine.at) map.set(e.lookId, e); }
    return [...map.values()];
  };
  const liked = taste("liked"), dismissed = taste("dismissed");
  const at = (l: typeof liked, id: string) => l.find((e) => e.lookId === id)?.at ?? "";
  out.liked = liked.filter((e) => e.at >= at(dismissed, e.lookId));
  out.dismissed = dismissed.filter((e) => e.at > at(liked, e.lookId));
  const uniq = <T,>(x: T[], y: T[]) => [...new Set([...x, ...y])];
  const p = a.preferences, q = b.preferences;
  out.preferences = {
    likedColors: uniq(p.likedColors, q.likedColors), avoidedColors: uniq(p.avoidedColors, q.avoidedColors), fits: uniq(p.fits, q.fits),
    fabrics: uniq(p.fabrics, q.fabrics), occasions: uniq(p.occasions, q.occasions), notes: p.notes || q.notes,
    ...(p.styles || q.styles ? { styles: uniq(p.styles ?? [], q.styles ?? []) } : {}), ...(p.customStyles || q.customStyles ? { customStyles: uniq(p.customStyles ?? [], q.customStyles ?? []).slice(0, 20) } : {}),
    ...((p.resetAt ?? "") > (q.resetAt ?? "") ? { resetAt: p.resetAt } : q.resetAt ? { resetAt: q.resetAt } : {}),
  };
  // The furniture is one thing: the newest arrangement wins. Items whose unit is gone find a new place in arrange().
  if (b.layout && (!a.layout || b.layout.updatedAt > a.layout.updatedAt)) out.layout = b.layout;
  const onboarding = joinOnboarding(a.onboarding, b.onboarding);
  if (onboarding) out.onboarding = onboarding;
  return out;
}
