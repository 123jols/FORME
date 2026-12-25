import { describe, expect, it } from "vitest";
import type { ClosetItem, GarmentDef, OutfitItem } from "@/contracts";
import { DEFAULT_LAYOUT } from "@/data/closet-space";
import { TEST_CLOSET } from "@/data/test-closet";
import { closetTotals, costPerWear, preferOwned } from "@/lib/budget";
import { duplicates, statistics } from "@/lib/closet-search";
import { fitCheck } from "@/lib/fit-check";
import { makeItem } from "@/lib/outfit";
import { missingSamples, sampleUnit } from "@/lib/test-closet";
import { byId, own } from "./fixtures";

const on = (id: string, p: Partial<OutfitItem> = {}) => makeItem(byId[id], p);
const check = (items: OutfitItem[], closet: ClosetItem[] = [], wishes?: Parameters<typeof fitCheck>[3]) => fitCheck({ items }, byId, closet, wishes);
const product = { currency: "PHP", prices: [{ amount: 899, at: "2026-12-01T00:00:00.000Z", source: "you" as const }], variants: [], sizes: [], images: [], sources: {}, importedAt: "2026-12-01T00:00:00.000Z", history: [] };

describe("fit check", () => {
  it("lists what is worn from the skin outwards and says whose it is", () => {
    const closet = [own("mine", "tee"), own("test", "jeans", { sample: "jeans-black" }), own("wish", "jacket", { status: "want", product })];
    const r = check([on("watch"), on("jacket", { closetItemId: "wish" }), on("jeans", { closetItemId: "test" }), on("tee", { closetItemId: "mine", colorId: "black" }), on("sneakers")], closet);
    expect(r.pieces.map((p) => [p.name, p.state])).toEqual([["mine", "owned"], ["test", "test"], ["sneakers", "missing"], ["wish", "wanted"], ["watch", "missing"]]);
    expect(r.pieces[0].color).toBe("Black");
    expect(r.toBuy).toEqual({ count: 3, knownPHP: 899, unknown: 2 });
    expect(r.notes).toEqual([]);
  });
  it("never uses an estimate or a foreign price", () => {
    const closet = [own("w", "tee", { status: "want", product: { ...product, currency: "USD" } })];
    const r = check([on("tee", { closetItemId: "w" }), on("jeans")], closet);
    expect(r.toBuy).toEqual({ count: 2, knownPHP: 0, unknown: 2 });
    expect(r.pieces.every((p) => p.pricePHP === undefined)).toBe(true);
    expect(check([on("jeans")], [], [{ id: "x", name: "Jeans", slot: "bottom", type: "jeans", garmentId: "jeans", pricePHP: 700, bought: false, createdAt: "" }]).toBuy).toEqual({ count: 1, knownPHP: 700, unknown: 0 });
  });
  it("recognises an owned thing in the same colour only, the real one before a test piece", () => {
    const closet = [own("t", "tee", { sample: "x" }), own("m", "tee")];
    expect(check([on("tee", { colorId: "black" })], closet).pieces[0]).toMatchObject({ state: "owned", closetItemId: "m" });
    expect(check([on("tee")], closet).pieces[0].state).toBe("missing");
  });
  it("says what is open, one line each", () => {
    expect(check([]).notes).toEqual(["Nothing is worn yet."]);
    expect(check([on("jacket")]).notes).toEqual(["Nothing under the jacket yet.", "Nothing on the legs yet.", "Nothing on the feet yet."]);
    const closet = [own("tee", "tee", { laundry: "washing" }), own("jeans", "jeans", { status: "ordered" }), own("shoes", "sneakers", { laundry: "worn" })];
    expect(check([on("tee", { closetItemId: "tee" }), on("jeans", { closetItemId: "jeans" }), on("sneakers", { closetItemId: "shoes" })], closet).notes)
      .toEqual(["tee is being washed.", "jeans is ordered and has not arrived."]);
  });
  it("treats a returned thing and an unknown garment as not owned", () => {
    const r = check([on("tee", { closetItemId: "r" }), { ...on("jeans"), garmentId: "gone" }], [own("r", "tee", { status: "returned" })]);
    expect(r.pieces.map((p) => p.state)).toEqual(["missing", "missing"]);
  });
});

describe("test closet", () => {
  const TYPES: Record<string, string> = { cap: "baseball cap", "crossbody-black": "crossbody bag", hoodie: "hoodie", "shirt-blue": "shirt" };
  const all: Record<string, GarmentDef> = Object.fromEntries(TEST_CLOSET.map((s, n) => [s.garmentId, { ...byId.tee, id: s.garmentId, slot: (["top", "bottom", "outerwear", "shoes", "accessory"] as const)[Math.floor(n / 5)], type: TYPES[s.garmentId] ?? "thing", fabrics: ["cotton", "suede"] }]));
  it("has five of everything under keys that do not repeat", () => {
    expect(TEST_CLOSET).toHaveLength(25);
    expect(new Set(TEST_CLOSET.map((s) => s.key)).size).toBe(25);
    const { items, missing } = missingSamples([], all);
    expect(missing).toEqual([]);
    for (const s of ["top", "bottom", "outerwear", "shoes", "accessory"]) expect(items.filter((c) => c.slot === s)).toHaveLength(5);
    expect(items.find((c) => c.sample === "sneakers-grey")?.fabric).toBe("suede");
    expect(["jeans-black", "jeans-light", "cap-black"].map((k) => items.find((c) => c.sample === k)?.fit)).toEqual(["oversized", "oversized", "regular"]);
  });
  it("adds only what exists and is not there yet", () => {
    const now: Record<string, GarmentDef> = { ...all, loafers: { ...all.loafers, glb: null } };
    delete now["polo-tipped"];
    const { items, missing } = missingSamples([own("a", "tee", { sample: "cap-black", name: "Renamed" })], now);
    expect(missing).toEqual(["Cream tipped polo", "Black loafers"]);
    expect(items).toHaveLength(22);
  });
  it("puts shirts in drawers, jackets on the rail, shoes in the cabinet and small things in the tray", () => {
    const { items } = missingSamples([], all), kind = (key: string) => sampleUnit({ ...own("x", "tee"), ...items.find((c) => c.sample === key) }, DEFAULT_LAYOUT)?.kind;
    expect(["shirt-blue", "jeans-black", "leather-brown", "hoodie-grey", "loafers-black", "cap-black", "watch-silver", "crossbody-black"].map(kind)).toEqual(["drawer", "drawer", "rail", "rail", "cabinet", "tray", "tray", "bag"]);
  });
  it("stays out of money and wears, but counts as a thing", () => {
    const test = own("t", "tee", { sample: "x", pricePHP: 500, worn: ["2026-12-01"] }), mine = own("m", "jeans", { pricePHP: 1000, worn: ["2026-12-01", "2026-12-02"] });
    expect(costPerWear(test)).toBeNull();
    expect(closetTotals([test, mine], "2026-12-25")).toMatchObject({ spent: 1000, priced: 1, wears: 2, untouched: [] });
    const s = statistics([test, mine]);
    expect(s).toMatchObject({ total: 2, samples: 1, wears: 2, spent: 1000, priced: 1, available: 2 });
    expect(s.mostWorn).toEqual([mine]); expect(s.costPerWear.map((c) => c.item.id)).toEqual(["m"]);
    expect(statistics([own("t", "tee", { sample: "x" })]).neverWorn).toEqual([]);
  });
  it("never stands in the way of a real thing", () => {
    const test = own("t", "tee", { sample: "x" }), mine = own("m", "tee");
    expect(duplicates({ ...mine, id: "new", name: "t" }, [test])).toEqual([]);
    const look = { items: [on("tee")] } as unknown as Parameters<typeof preferOwned>[0];
    expect(preferOwned(look, [test, mine]).items[0].closetItemId).toBe("m");
    expect(preferOwned(look, [test]).items[0].closetItemId).toBe("t");
  });
});
