import { describe, expect, it } from "vitest";
import { STARTER_LOOKS } from "@/data/looks";
import { harmony } from "@/lib/color";
import { makeItem, type GarmentIndex } from "@/lib/outfit";
import { DEFAULT_LIGHTING, STUDIOS, studioOf } from "@/data/studio";
import { clockLabel, daylightAt } from "@/lib/daylight";
import { displaced, itemsKey, layerNeighbour, moveLayer, wear } from "@/lib/outfit";
import { choices, completeLook, fiveLooks, harmonize, quickSwap, recentlyWorn, smartMatch, unlocks } from "@/lib/smart";
import { styleEvolution } from "@/lib/style-evolution";
import { emptyLibrary } from "@/state/schema";
import { railFor, recall } from "@/lib/wardrobe";
import { byId as G, own } from "./fixtures";

const list = Object.values(G), pool = choices(list, []), HOT = { feels: 34, humidity: 80, rain: 0 };
const ids = (l: { garmentId: string }[]) => l.map((i) => i.garmentId);

describe("choices", () => {
  it("offers only owned, clean, wearable clothes for My closet only", () => {
    const closet = [own("a", "tee"), own("b", "jeans", { laundry: "washing" }), own("c", "sweat", { garmentId: undefined }), own("d", "linen", { colors: ["#112233"] })];
    const c = choices(list, closet, { ownedOnly: true });
    expect(c.map((x) => x.item.closetItemId)).toEqual(["a", "d"]);
    expect(c[1].item.hex).toBe("#112233");
    expect(choices([{ ...G.tee, glb: null }], [own("a", "tee")])).toEqual([]);
  });
});

describe("smart match", () => {
  it("covers the other places, best first, one entry per garment", () => {
    const m = smartMatch(makeItem(G.tee), pool, G);
    expect(m.top).toBeUndefined();
    expect(new Set(m.bottom?.map((x) => x.garment.id)).size).toBe(m.bottom?.length);
    const s = m.accessory!.map((x) => x.score);
    expect(s).toEqual([...s].sort((a, b) => b - a));
  });
  it("prefers what the user owns when all else is equal", () => {
    const m = smartMatch(makeItem(G.tee), choices(list, [own("mine", "jeans", { colors: ["#161616"] })]), G);
    expect(m.bottom?.[0].item.closetItemId).toBe("mine");
  });
});

describe("complete the look", () => {
  const now = [makeItem(G.tee), makeItem(G.jeans), makeItem(G.sneakers), makeItem(G.watch)];
  it("keeps the garment, locked pieces and accessories, and varies the rest", () => {
    const locked = now.map((i) => (i.garmentId === "sneakers" ? { ...i, locked: true } : i));
    const v = completeLook(locked, locked[0], pool, G);
    expect(v).toHaveLength(3);
    for (const x of v) { expect(ids(x.items)).toEqual(expect.arrayContaining(["tee", "sneakers", "watch"])); expect(ids(x.items)).not.toContain("loafers"); expect(x.why).toMatch(/ and .*\.$/); }
    expect(new Set(v.map((x) => ids(x.items).join())).size).toBe(3);
  });
  it("leaves the leather jacket out in Cebu heat", () => {
    expect(ids(completeLook(now, now[0], pool, G, { conditions: HOT })[0].items)).not.toContain("jacket");
  });
  it("returns less rather than repeating itself", () => {
    expect(completeLook([makeItem(G.tee)], makeItem(G.tee), [], G)).toEqual([]);
    const one = choices(list, [own("a", "tee"), own("b", "jeans")], { ownedOnly: true });
    expect(completeLook([one[0].item], one[0].item, one, G)).toHaveLength(1);
  });
});

describe("colour, swap and memory", () => {
  it("ranks a garment's colours against the rest of the outfit", () => {
    const red = "#C0392B", wild: GarmentIndex = { ...G, tee: { ...G.tee, colors: [{ id: "green", name: "Green", hex: "#27AE60" }, ...G.tee.colors] } };
    const h = harmonize([makeItem(wild.tee, { colorId: "green" }), makeItem(G.jeans, { hex: red })], "tee", wild);
    expect(h.at(-1)).toMatchObject({ colorId: "green", current: true });
    expect(h[0].score).toBeGreaterThan(harmony("#27AE60", red));
  });
  it("swaps within one place and wraps around", () => {
    expect(quickSwap(list, "tee", 1)?.id).toBe("sweat");
    expect(quickSwap(list, "tee", -1)?.id).toBe("linen");
    expect(quickSwap(list, "watch", 1)?.id).toBe("bracelet");
    expect(quickSwap(list, "glasses", 1)).toBeNull();
  });
  it("recalls a garment's own choice first, then the usual fit for that slot", () => {
    const m = { colorId: "black", fabric: "fleece" as const, fit: "oversized" as const, controls: {} };
    expect(recall(G.sweat, { sweat: m }, G)).toMatchObject({ colorId: "black", fit: "oversized" });
    expect(recall(G.tee, { sweat: m }, G).fit).toBe("regular");
    expect(recall(G.tee, { sweat: m, linen: m }, G).fit).toBe("oversized");
    expect(recall(G.jeans, { sweat: m, linen: m }, G).fit).toBe("regular");
  });
  it("puts hoodies on their own rail as well as their slot's", () => {
    const hoodie = { ...G.sweat, id: "hoodie", tags: ["hoodie"] }, all = [...list, hoodie, { ...hoodie, id: "ghost", glb: null }];
    expect(railFor(all, "hoodie").map((g) => g.id)).toEqual(["hoodie"]);
    expect(railFor(all, "top").map((g) => g.id)).toContain("hoodie");
  });
  it("lists each worn outfit once, newest first", () => {
    const w = (id: string, date: string, lookId?: string) => ({ id, date, closetItemIds: [], garmentIds: [], createdAt: date, ...(lookId ? { lookId } : {}) });
    const r = recentlyWorn({ looks: [], wears: [w("1", "2026-01-01", "starter-001"), w("2", "2026-01-05", "starter-002"), w("3", "2026-01-09", "starter-001"), w("4", "2026-01-10"), w("5", "2026-01-11", "gone")] }, {});
    expect(r.map((x) => [x.date, x.outfit.name])).toEqual([["2026-01-09", STARTER_LOOKS[0].name], ["2026-01-05", STARTER_LOOKS[1].name]]);
  });
});

describe("layering", () => {
  const base = [makeItem(G.tee), makeItem(G.jeans), makeItem(G.jacket)];
  it("adds one over the other, at most two, below the jacket", () => {
    const two = wear(base, G.linen, G, {}, true);
    expect(ids(two)).toEqual(["tee", "linen", "jeans", "jacket"].filter((x) => ids(two).includes(x)).sort((a, b) => ids(two).indexOf(a) - ids(two).indexOf(b)));
    expect(ids(two).indexOf("linen")).toBeGreaterThan(ids(two).indexOf("tee"));
    expect(ids(two).at(-1)).toBe("jacket");
    expect(displaced(two, G.sweat, G, true)?.garmentId).toBe("linen");
    const three = ids(wear(two, G.sweat, G, {}, true));
    expect(three).toContain("tee"); expect(three).not.toContain("linen");
  });
  it("replaces as before without the option", () => expect(ids(wear(base, G.linen, G))).not.toContain("tee"));
  it("swaps neighbours of one slot only, and back again", () => {
    const two = wear(base, G.linen, G, {}, true), swapped = moveLayer(two, "linen", -1, G);
    expect(ids(swapped).indexOf("linen")).toBeLessThan(ids(swapped).indexOf("tee"));
    expect(ids(moveLayer(swapped, "linen", 1, G))).toEqual(ids(two));
    expect(moveLayer(two, "linen", 1, G)).toBe(two);
    expect(layerNeighbour(base, "jacket", -1, G)).toBeUndefined();
    expect(itemsKey(swapped)).not.toBe(itemsKey(two));
  });
  it("keeps its place when restyled", () => {
    const swapped = moveLayer(wear(base, G.linen, G, {}, true), "linen", -1, G);
    expect(ids(wear(swapped, G.linen, G, { colorId: "black" }))).toEqual(ids(swapped));
  });
});

describe("studios and time of day", () => {
  it("has eight studios that can all be recognised again", () => {
    expect(STUDIOS).toHaveLength(8);
    for (const s of STUDIOS) expect(studioOf(s.appearance, s.scene)).toBe(s.id);
    expect(studioOf("porcelain", "street")).toBeNull();
  });
  it("moves without jumps through the whole day and joins at midnight", () => {
    let last = daylightAt(0);
    for (let h = 0; h <= 24; h += 0.05) {
      const d = daylightAt(h);
      expect(Math.abs(d.lighting.azimuth - last.lighting.azimuth)).toBeLessThan(8);
      expect(Math.abs(d.lighting.intensity - last.lighting.intensity)).toBeLessThan(0.05);
      expect(d.keyColor).toMatch(/^#[0-9a-f]{6}$/);
      last = d;
    }
    expect(daylightAt(24)).toEqual(daylightAt(0));
    expect(daylightAt(12).lighting.intensity).toBeGreaterThan(DEFAULT_LIGHTING.intensity);
    expect(daylightAt(17.5).label).toBe("Sunset");
    expect([clockLabel(17.5), clockLabel(23.9999), clockLabel(24)]).toEqual(["17:30", "00:00", "00:00"]);
  });
});

describe("original features", () => {
  it("makes five looks from one piece, and starts from shoes too", () => {
    const five = fiveLooks(makeItem(G.jeans), pool, G);
    expect(five).toHaveLength(5);
    expect(new Set(five.map((v) => itemsKey(v.items))).size).toBe(5);
    for (const v of fiveLooks(makeItem(G.loafers), pool, G)) { expect(ids(v.items)).toContain("loafers"); expect(ids(v.items)).not.toContain("sneakers"); }
  });
  it("ranks what to add by the outfits it really unlocks", () => {
    const u = unlocks(list, [own("a", "tee"), own("b", "linen"), own("c", "sneakers")]);
    expect(u[0].garment.slot).toBe("bottom"); expect(u[0].combinations).toBe(2);
    expect(u.map((x) => x.garment.id)).not.toContain("tee");
    expect(unlocks(list, [])).toEqual([]);
  });
  it("tells how a style moved between months, and only when there is enough", () => {
    const look = (id: string, at: string, item: Parameters<typeof makeItem>[1]) => ({ ...STARTER_LOOKS[0], id, createdAt: at, updatedAt: at, items: [makeItem(G.tee, item)], scene: null, lighting: DEFAULT_LIGHTING, favorite: false });
    const lib = { ...emptyLibrary(), looks: [
      look("1", "2026-01-10T04:00:00Z", { colorId: "white", fit: "regular" }), look("2", "2026-01-11T04:00:00Z", { colorId: "white", fit: "regular" }),
      look("3", "2026-04-10T04:00:00Z", { colorId: "black", fit: "oversized" }), look("4", "2026-04-11T04:00:00Z", { colorId: "black", fit: "oversized" }),
    ] };
    const e = styleEvolution(lib, G);
    expect(e.periods.map((p) => p.month)).toEqual(["2026-01", "2026-04"]);
    expect(e.changes).toEqual(expect.arrayContaining(["Your clothes sit looser than in January 2026.", "Black has grown the most in your palette since January 2026.", "You reach for white less than you did."]));
    expect(styleEvolution({ ...lib, looks: lib.looks.slice(0, 3) }, G)).toMatchObject({ ready: false, changes: [] });
    expect(styleEvolution({ ...lib, preferences: { ...lib.preferences, resetAt: "2026-05-01" } }, G).periods).toEqual([]);
  });
});
