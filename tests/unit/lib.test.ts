import { describe, expect, it } from "vitest";
import { DEFAULT_MEASUREMENTS, DEFAULT_PROFILE } from "@/data/body";
import { STARTER_LOOKS } from "@/data/looks";
import { estimate, resetBody, withMeasurement, withoutOverride, withSilhouette } from "@/lib/body";
import { costPerWear, outfitBudget, preferOwned } from "@/lib/budget";
import { isNeutral } from "@/lib/color";
import { packBag, wearAgain } from "@/lib/combine";
import { advise, outfitScore } from "@/lib/dressing";
import { addDays, daysBetween, nowIso } from "@/lib/id";
import { applyKeepingLocked, itemsKey, makeItem, normalizeItem, patchItem, sameOutfit, wear } from "@/lib/outfit";
import { fromCloset, fromGarment } from "@/lib/pieces";
import { itemSearch, searchTerms, shopLinks } from "@/lib/shopping";
import { styleDna } from "@/lib/style-dna";
import { formatMeasure } from "@/lib/units";
import { conditionsFor, parseWeather, CITIES } from "@/lib/weather";
import { outfitSchema, emptyLibrary, measurementsSchema } from "@/state/schema";
import { byId, own } from "./fixtures";

const G = byId, ids = (l: { garmentId: string }[]) => l.map((i) => i.garmentId);
const HOT = { feels: 34, humidity: 80, rain: 10 };

describe("outfit", () => {
  const base = ["tee", "jeans", "sneakers", "watch"].map((id) => makeItem(G[id]));
  it("keeps one garment per slot and one accessory per zone", () => {
    expect(ids(wear(base, G.sweat, G))).toEqual(["sweat", "jeans", "sneakers", "watch"]);
    expect(ids(wear(base, G.glasses, G))).toHaveLength(5);
    expect(ids(wear(base, G.bracelet, G))).not.toContain("watch");
  });
  it("orders layers outwards with accessories last", () => expect(ids(wear(base, G.jacket, G))).toEqual(["tee", "jeans", "sneakers", "jacket", "watch"]));
  it("falls back when a garment does not support a value", () => {
    const i = normalizeItem({ garmentId: "jacket", colorId: "chocolate", fabric: "denim", fit: "extra", controls: { open: 2, tuck: 1 } }, G.jacket);
    expect(i).toMatchObject({ colorId: "white", fabric: "leather", fit: "regular", controls: { open: 1 } });
    expect(normalizeItem(base[0], G.tee)).toBe(base[0]);
  });
  it("merges controls when patching", () => {
    const items = patchItem(patchItem([makeItem(G.jacket)], "jacket", { controls: { open: 0.4 } }, G.jacket), "jacket", { colorId: "black" }, G.jacket);
    expect(items[0]).toMatchObject({ colorId: "black", controls: { open: 0.4 } });
  });
  it("keeps locked pieces when remixing", () => {
    const now = base.map((i) => (i.garmentId === "jeans" ? { ...i, locked: true } : i));
    expect(ids(applyKeepingLocked(now, [makeItem(G.linen), makeItem(G.trousers), makeItem(G.loafers)], G))).toEqual(["linen", "jeans", "loafers"]);
  });
  it("compares clothes, not metadata", () => {
    expect(itemsKey(base)).toBe(itemsKey([...base].reverse().map((i) => ({ ...i, locked: true }))));
    expect(sameOutfit(STARTER_LOOKS[0], { ...STARTER_LOOKS[0], name: "x" })).toBe(true);
    expect(sameOutfit(STARTER_LOOKS[0], STARTER_LOOKS[1])).toBe(false);
  });
  it("ships eight valid starter looks", () => {
    expect(STARTER_LOOKS.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    for (const l of STARTER_LOOKS) expect(outfitSchema.safeParse(l).success).toBe(true);
  });
});

describe("body", () => {
  it("returns the mannequin's own numbers for the default", () => expect(estimate(172, 63, 0.2, "regular")).toEqual(DEFAULT_MEASUREMENTS));
  it("puts weight mostly on the waist and leaves bones alone", () => {
    const b = withMeasurement(DEFAULT_PROFILE, "weight", 85).measurements, d = DEFAULT_MEASUREMENTS;
    expect(b.waist / d.waist).toBeGreaterThan(b.shoulder / d.shoulder);
    expect(b.leg).toBe(d.leg);
  });
  it("keeps what the user set, and gives it back", () => {
    const set = withMeasurement(withMeasurement(DEFAULT_PROFILE, "waist", 80), "weight", 90);
    expect(set.measurements.waist).toBe(80);
    expect(withoutOverride(set, "waist").measurements.waist).toBeGreaterThan(80);
    expect(resetBody(set).measurements).toEqual(DEFAULT_MEASUREMENTS);
  });
  it("trades leg for torso at a fixed height", () => {
    const b = withMeasurement(DEFAULT_PROFILE, "leg", 96).measurements;
    expect(b.torso).toBeCloseTo(DEFAULT_MEASUREMENTS.torso - 4.5);
  });
  it("stays in range at the extremes", () => {
    for (const h of [145, 172, 205]) for (const w of [38, 70, 150]) for (const p of [0, 1]) for (const s of ["slim", "plus", "broad", "curvy"] as const)
      expect(measurementsSchema.safeParse(estimate(h, w, p, s)).success).toBe(true);
    expect(withSilhouette(DEFAULT_PROFILE, "plus").measurements.weight).toBeGreaterThan(85);
  });
  it("formats units", () => {
    expect(formatMeasure("height", 172, "imperial")).toBe("5 ft 7.5 in");
    expect(formatMeasure("weight", 63, "imperial")).toBe("139 lb");
    expect(formatMeasure("waist", 74, "metric")).toBe("74 cm");
  });
});

describe("money", () => {
  it("needs a price and a wear", () => {
    expect(costPerWear({ pricePHP: 900, worn: ["2026-01-01", "2026-01-02", "2026-01-03"] })).toBe(300);
    expect(costPerWear({ pricePHP: 900, worn: [] })).toBeNull();
    expect(costPerWear({ worn: ["2026-01-01"] })).toBeNull();
  });
  it("counts owned pieces as paid and says which prices are estimates", () => {
    const outfit = { items: [makeItem(G.tee, { closetItemId: "c1" }), makeItem(G.jacket), makeItem(G.jeans)] };
    const wish = { id: "w", name: "Jeans", slot: "bottom" as const, type: "denim", garmentId: "jeans", pricePHP: 800, bought: false, createdAt: "2026-01-01" };
    const b = outfitBudget(outfit, G, [own("c1", "tee")], [wish], 5000);
    expect(b.pieces.map((p) => p.kind)).toEqual(["owned", "estimate", "yours"]);
    expect(b).toMatchObject({ total: [2800, 6800], verdict: "maybe", left: -1800 });
  });
  it("uses each owned piece once", () => {
    const o = { ...STARTER_LOOKS[0], items: [makeItem(G.tee), makeItem(G.jeans)] };
    expect(preferOwned(o, [own("c1", "tee")]).items.map((i) => i.closetItemId)).toEqual(["c1", undefined]);
  });
});

describe("shopping", () => {
  it("writes a description without repeating words", () => {
    expect(searchTerms({ type: "leather jacket", color: "Chocolate", fit: "oversized", fabric: "leather" })).toBe("chocolate oversized leather jacket");
    expect(itemSearch(makeItem(G.jeans, { fit: "oversized" }), G.jeans)).toBe("white wide-leg denim");
  });
  it("encodes every link and never leaves https", () => {
    for (const l of shopLinks("tee & \"cap\" #1")) { const u = new URL(l.href); expect(u.protocol).toBe("https:"); expect(u.hash).toBe(""); }
  });
});

describe("weather and dressing", () => {
  const raw = {
    current: { time: "2026-12-25T15:15", temperature_2m: 30.8, relative_humidity_2m: 62, apparent_temperature: 34, weather_code: 1, wind_speed_10m: 15, is_day: 1 },
    hourly: { time: ["2026-12-25T14:00", "2026-12-25T15:00", "2026-12-25T16:00", "2026-12-25T17:00", "2026-12-25T18:00"], precipitation_probability: [90, 5, 40, 10, 95] },
    daily: { time: ["2026-12-25", "2026-12-26"], weather_code: [61, null], temperature_2m_max: [31, null], temperature_2m_min: [25, null], apparent_temperature_max: [35, null], precipitation_probability_max: [95, null], relative_humidity_2m_mean: [80, null] },
  };
  it("reads the next hours of rain and drops empty days", () => {
    const w = parseWeather(raw, CITIES[0], "now");
    expect(w.now.rain).toBe(40);
    expect(w.days).toHaveLength(1);
    expect(conditionsFor(w, {}, "2026-12-26")).toBeNull();
    expect(conditionsFor(w, { occasion: "work" }, "2026-12-25")).toMatchObject({ feels: 35, rain: 95, occasion: "work" });
  });
  it("rejects a malformed answer", () => expect(() => parseWeather({ current: {} }, CITIES[0], "now")).toThrow());
  const P = (...x: string[]) => x.map((id) => fromGarment(G[id]));
  it("prefers linen to leather in Cebu heat, and the reverse in the cold", () => {
    const light = P("linen", "trousers", "sneakers"), heavy = P("sweat", "jeans", "jacket", "sneakers");
    expect(outfitScore(light, HOT)).toBeGreaterThan(outfitScore(heavy, HOT) + 0.3);
    expect(outfitScore(heavy, { feels: 14, humidity: 50, rain: 0 })).toBeGreaterThan(outfitScore(light, { feels: 14, humidity: 50, rain: 0 }));
  });
  it("gives specific advice and stays quiet when nothing is wrong", () => {
    expect(advise(P("tee", "jacket", "sneakers"), HOT)[0].pieceId).toBe("jacket");
    expect(advise(P("linen", "trousers", "sneakers"), HOT)).toEqual([]);
    expect(advise(P("tee"), { ...HOT, aircon: true }).some((a) => a.text.includes("air-conditioned"))).toBe(true);
  });
});

describe("wear again", () => {
  const closet = [
    own("old tee", "tee", { worn: ["2026-01-02"] }), own("new tee", "linen", { worn: ["2026-06-29"] }), own("dirty", "sweat", { laundry: "washing" }),
    own("denim", "jeans", { worn: ["2026-06-01"] }), own("slacks", "trousers"), own("kicks", "sneakers", { worn: ["2026-06-30"] }),
  ];
  it("suggests rested, clean, distinct outfits with a true reason", () => {
    const r = wearAgain(closet, G, { today: "2026-07-01" });
    const names = r.map((x) => x.pieces.map((p) => p.id));
    expect(names.flat()).not.toContain("dirty");
    expect(names[0]).toContain("old tee");
    expect(new Set(names.map((n) => n.join())).size).toBe(r.length);
    expect(wearAgain([closet[0], closet[3]], G, { today: "2026-07-01" })[0].why).toBe("old tee was last worn 180 days ago.");
  });
  it("has nothing to say without a top and a bottom", () => expect(wearAgain([closet[0]], G)).toEqual([]));
});

describe("packing", () => {
  const pool = [...["tee", "linen", "sweat", "jeans", "trousers", "sneakers", "loafers", "jacket"].map((id) => fromGarment(G[id])), ...["a", "b", "c"].map((n) => fromCloset(own(n, "tee"), G))];
  it("packs light for heat and dresses every day", () => {
    const bag = packBag(pool, { days: 4, feels: 33, rain: 20, activities: ["beach", "dinner"] });
    expect(bag.days).toHaveLength(4);
    expect(bag.pieces.map((p) => p.id)).not.toContain("jacket");
    expect(bag.pieces.map((p) => p.id)).not.toContain("sweat");
    expect(bag.days[0].pieces[0].id).not.toBe(bag.days[1].pieces[0].id);
    expect(bag.missing).toEqual([]);
  });
  it("adds a layer for cold and reports gaps honestly", () => {
    expect(packBag(pool, { days: 2, feels: 15, rain: 0, activities: [] }).pieces.map((p) => p.id)).toContain("jacket");
    expect(packBag([], { days: 2, feels: 30, rain: 0, activities: [] })).toMatchObject({ days: [], combinations: 0, missing: ["No tops to choose from", "No bottoms to choose from", "No shoes to choose from"] });
  });
});

describe("style dna", () => {
  const look = (n: number, g: string[]) => ({ ...STARTER_LOOKS[0], id: `l${n}`, items: g.map((id) => makeItem(G[id])), updatedAt: `2026-02-0${n}T00:00:00Z`, scene: null, lighting: { azimuth: 0, elevation: 40, intensity: 1, softness: 1 }, favorite: false });
  it("says nothing without evidence", () => {
    const d = styleDna(emptyLibrary(), G);
    expect(d).toMatchObject({ ready: false, needed: 3, observations: [], colors: [] });
  });
  it("reports what repeats, and forgets on reset", () => {
    const lib = { ...emptyLibrary(), looks: [look(1, ["tee", "jeans"]), look(2, ["tee", "jeans", "jacket"]), look(3, ["linen", "trousers"])] };
    const d = styleDna(lib, G);
    expect(d.ready).toBe(true);
    expect(d.pairs[0]).toEqual({ a: "T-shirt", b: "wide-leg denim", looks: 2 });
    expect(d.colors.reduce((n, c) => n + c.share, 0)).toBeCloseTo(1);
    expect(styleDna({ ...lib, preferences: { ...lib.preferences, resetAt: "2026-03-01" } }, G).looks).toBe(0);
  });
});

describe("small things", () => {
  it("never gives two edits the same time", () => { const t = Array.from({ length: 50 }, nowIso); expect(new Set(t).size).toBe(50); expect([...t].sort()).toEqual(t); });
  it("knows neutrals", () => { for (const h of ["#4A2E22", "#EFE6D2", "#A9BDD3", "#161616"]) expect(isNeutral(h)).toBe(true); expect(isNeutral("#C0392B")).toBe(false); });
  it("does day arithmetic across months", () => { expect(addDays("2026-02-27", 3)).toBe("2026-03-02"); expect(daysBetween("2026-02-27", "2026-03-02")).toBe(3); });
});
