import { describe, expect, it } from "vitest";
import type { ClosetItem, SavedLook } from "@/contracts";
import { DEFAULT_LAYOUT } from "@/data/closet-space";
import { STARTER_LOOKS } from "@/data/looks";
import { duplicates, hashDistance, searchCloset, statistics } from "@/lib/closet-search";
import { arrange, canRemoveUnit, emptyUnit, freeze, homePatch, laundryDue, laundryPatch, placeAt, suggestUnit, type ItemPatches } from "@/lib/closet-space";
import { shuffleOwned, wearToday } from "@/lib/today";
import { choices } from "@/lib/smart";
import { byId, own } from "./fixtures";

const L = DEFAULT_LAYOUT, at = (n: number) => `2026-01-01T00:00:0${n}.000Z`;
const put = (closet: ClosetItem[], p: ItemPatches) => closet.map((c) => ({ ...c, ...p[c.id] }));
const ids = (closet: ClosetItem[], unit: string, layout = L) => arrange(closet, layout).in[unit].map((c) => c.id);
const tees = ["a", "b", "c", "d"].map((id, n) => own(id, "tee", { createdAt: at(n) }));

describe("arrange", () => {
  it("gives things from before My Wardrobe a fitting place without writing", () => {
    const old = [own("t", "tee"), own("j", "jeans"), own("k", "jacket"), own("s", "sneakers"), own("w", "watch"), own("h", "sweat"), own("bag", "watch", { type: "tote bag", garmentId: undefined }), own("sh", "jeans", { type: "shorts" })];
    expect(arrange(old, L).unitOf).toEqual({ t: "drawer-1", j: "drawer-4", k: "rail-1", s: "cabinet-1", w: "tray-1", h: "shelf-1", bag: "bag-1", sh: "drawer-3" });
    expect(old.every((c) => !c.place)).toBe(true);
  });
  it("shows anything being washed in the basket, even when only the state was saved", () => {
    const a = arrange([own("t", "tee", { laundry: "washing" }), own("u", "tee", { laundry: "worn" })], L);
    expect(a.unitOf).toEqual({ t: "basket-1", u: "drawer-1" });
    expect(a.homeOf.t).toBe("drawer-1");
  });
  it("shows favourites in addition to their own place", () => {
    const a = arrange([own("t", "tee", { favorite: true })], L);
    expect(a.in["favorites-1"]).toHaveLength(1); expect(a.unitOf.t).toBe("drawer-1");
  });
  it("finds a new place when the unit is gone", () => {
    expect(arrange([own("t", "tee", { place: { unitId: "x", index: 0 }, home: { unitId: "x", index: 0 } })], L).unitOf.t).toBe("drawer-1");
  });
  it("suggests the only storage left", () => {
    expect(suggestUnit(own("t", "tee"), { ...L, units: L.units.filter((u) => u.kind === "cabinet") })?.id).toBe("cabinet-1");
  });
});

describe("placeAt", () => {
  it("puts a thing at every position, and touches one record once there are keys", () => {
    let closet = put(tees, freeze(tees, L));
    for (const [id, to, want] of [["d", 0, "dabc"], ["d", 2, "abdc"], ["a", 99, "bdca"], ["c", 1, "bcda"]] as const) {
      const p = placeAt(arrange(closet, L), id, "drawer-1", to);
      expect(Object.keys(p)).toEqual([id]);
      closet = put(closet, p);
      expect(ids(closet, "drawer-1").join("")).toBe(want);
    }
  });
  it("still works on unplaced things and after hundreds of moves into one gap", () => {
    let closet = put(tees, placeAt(arrange(tees, L), "d", "drawer-1", 1));
    expect(ids(closet, "drawer-1").join("")).toBe("adbc");
    for (let i = 0; i < 300; i++) { const id = i % 2 ? "b" : "d"; closet = put(closet, placeAt(arrange(closet, L), id, "drawer-1", 1)); expect(ids(closet, "drawer-1")[1]).toBe(id); }
  });
});

describe("laundry", () => {
  it("goes to the basket and back to exactly the old spot, placed or not", () => {
    for (const start of [tees, put(tees, freeze(tees, L))]) {
      const b = start[1];
      let closet = put(start, { b: laundryPatch(b, "laundry", arrange(start, L), "now") });
      expect(ids(closet, "basket-1")).toEqual(["b"]);
      expect(ids(closet, "drawer-1").join("")).toBe("acd");
      for (const s of ["washing", "drying", "ready", "clean"] as const) {
        closet = put(closet, { b: laundryPatch(closet[1], s, arrange(closet, L), "now") });
        expect(ids(closet, "basket-1")).toEqual(["b"]);
      }
      closet = put(closet, { b: homePatch(closet[1], arrange(closet, L), "now") });
      expect(ids(closet, "drawer-1").join("")).toBe("abcd");
      expect(closet[1].laundry).toBe("clean");
    }
  });
  it("keeps something from the previous version in the basket when it turns clean", () => {
    const c = own("t", "tee", { laundry: "washing" }), closet = put([c], { t: laundryPatch(c, "clean", arrange([c], L), "now") });
    expect(arrange(closet, L).unitOf.t).toBe("basket-1");
  });
  it("reminds only when asked to, after the chosen days", () => {
    const c = own("t", "tee", { laundry: "laundry", laundryAt: "2026-05-01T12:00:00.000Z" });
    expect(laundryDue([c], L, "2026-06-01")).toEqual([]);
    expect(laundryDue([c], { ...L, remindAfterDays: 5 }, "2026-05-05")).toEqual([]);
    expect(laundryDue([c], { ...L, remindAfterDays: 5 }, "2026-05-06")).toHaveLength(1);
  });
});

describe("removing furniture", () => {
  it("moves everything, also what is in the basket at the moment", () => {
    let closet = put(tees, freeze(tees, L));
    closet = put(closet, { b: laundryPatch(closet[1], "laundry", arrange(closet, L), "now") });
    const rest = { ...L, units: L.units.filter((u) => u.id !== "drawer-1") };
    closet = put(closet, emptyUnit(closet, L, "drawer-1"));
    const a = arrange(closet, rest), to = a.unitOf.a;
    expect(to).toMatch(/^drawer-/);
    expect(a.unitOf).toEqual({ a: to, b: "basket-1", c: to, d: to });
    expect(a.homeOf.b).toBe(to);
    expect(a.in[to].map((c) => c.id)).toEqual(["a", "c", "d"]);
  });
  it("keeps the last basket and the last storage", () => {
    expect(canRemoveUnit(L, "basket-1")).toBe(false); expect(canRemoveUnit(L, "favorites-1")).toBe(true); expect(canRemoveUnit(L, "nope")).toBe(false);
    expect(canRemoveUnit({ ...L, units: L.units.filter((u) => ["rail-1", "basket-1", "favorites-1"].includes(u.id)) }, "rail-1")).toBe(false);
  });
});

describe("sorting", () => {
  it("sorts by colour, wears, brand and keeps the user's order for ties", () => {
    const closet = [own("black", "tee", { colors: ["#111111"], worn: ["2026-01-01"] }), own("white", "tee", { colors: ["#ffffff"], brand: "Zed" }), own("none", "tee", { colors: [], brand: "acme" })];
    const by = (sort: "color" | "most-worn" | "brand") => ids(closet, "drawer-1", { ...L, units: L.units.map((u) => (u.id === "drawer-1" ? { ...u, sort } : u)) });
    expect(by("color")).toEqual(["white", "black", "none"]);
    expect(by("most-worn")[0]).toBe("black");
    expect(by("brand")).toEqual(["none", "white", "black"]);
  });
});

describe("search", () => {
  const closet = [
    own("Washed tee", "tee", { colors: ["#3a3a3c"], fit: "oversized" }), own("Office shirt", "linen", { colors: ["#ffffff"], worn: ["2026-05-01"], occasions: ["work"] }),
    own("Court", "sneakers", { colors: ["#f8f8f8"], worn: ["2026-06-20"], brand: "Black Label" }), own("Biker", "jacket", { fit: "extra", colors: ["#5a3a28"], favorite: true }),
    own("Slim jacket", "jacket", { fit: "fitted", colors: ["#111111"] }), own("Blue jeans", "jeans", { colors: ["#3f6ea8"], laundry: "drying" }),
  ];
  const look = (id: string, favorite: boolean): SavedLook => ({ ...STARTER_LOOKS[0], id, name: id, favorite, scene: null, lighting: { azimuth: 0, elevation: 45, intensity: 1, softness: 0.5 } });
  const d = { closet, looks: [look("one", true), look("two", false)], wears: [] };
  const find = (q: string) => searchCloset(q, d, "2026-06-30").items.map((c) => c.id);
  it.each([
    ["Black shirts", ["Washed tee"]], ["White sneakers", ["Court"]], ["Oversized jackets", ["Biker"]], ["Clothes I have never worn", ["Washed tee", "Biker", "Slim jacket", "Blue jeans"]],
    ["leather jackets", ["Biker", "Slim jacket"]], ["pants", ["Blue jeans"]], ["black label", ["Court"]], ["in the laundry", ["Blue jeans"]], ["office shirt", ["Office shirt"]],
    ["something I haven't worn recently", []], ["favorites", ["Biker"]], ["biker", ["Biker", "Slim jacket"]], ["purple hats", []], ["zzz", []], ["shirts for work", ["Office shirt"]],
  ])("%s", (q, want) => { if (q.startsWith("something")) expect(find("clothes I haven't worn recently")).toEqual(["Washed tee", "Office shirt", "Biker", "Slim jacket", "Blue jeans"]); else expect(find(q)).toEqual(want); });
  it("answers questions about outfits with looks", () => {
    const r = searchCloset("My favorite outfits", d);
    expect(r).toMatchObject({ about: "looks", items: [], understood: ["Favorites"] }); expect(r.looks.map((l) => l.id)).toEqual(["one"]);
  });
  it("shows everything for an empty search and survives odd characters", () => { expect(find("  ")).toHaveLength(6); expect(find("([*")).toEqual([]); });
});

describe("duplicates and statistics", () => {
  it("asks about the same picture in the same colour, and about the same details", () => {
    const h = "00ff00ff00ff00ff", a = own("a", "tee", { imageHash: h }), near = own("n", "tee", { imageHash: "00ff00ff00ff00fe" }), white = own("w", "tee", { imageHash: h, colors: ["#ffffff"] });
    const twin = own("t", "tee", { name: "a", imageHash: undefined }), other = own("o", "tee");
    expect(hashDistance(h, "00ff00ff00ff00fe")).toBe(1);
    expect(duplicates(a, [a, near, white, twin, other]).map((x) => [x.item.id, x.reason])).toEqual([["n", "picture"], ["t", "details"]]);
  });
  it("counts only what is true", () => {
    const s = statistics([own("a", "tee", { pricePHP: 900, worn: ["2026-01-01", "2026-01-02", "2026-01-03"] }), own("b", "tee"), own("c", "jeans"), own("d", "jeans", { laundry: "laundry" }), own("e", "sneakers", { pricePHP: 100 })]);
    expect(s).toMatchObject({ total: 5, wears: 3, spent: 1000, priced: 2, combinations: 2, available: 4 });
    expect(s.costPerWear).toMatchObject([{ php: 300 }]); expect(s.inLaundry.map((c) => c.id)).toEqual(["d"]); expect(s.neverWorn).toHaveLength(4);
  });
});

describe("what should I wear today", () => {
  const closet = [
    own("tee 1", "tee"), own("tee 2", "tee", { colors: ["#ffffff"] }), own("linen", "linen", { colors: ["#c0272d"] }), own("jeans", "jeans", { colors: ["#33475f"] }), own("trousers", "trousers"),
    own("sneakers", "sneakers"), own("loafers", "loafers"), own("jacket", "jacket"), own("watch", "watch"),
  ];
  const real = (items: { closetItemId?: string }[], pool = closet) => items.every((i) => pool.some((c) => c.id === i.closetItemId && c.laundry === "clean"));
  it("gives three different outfits made only of real, clean, owned things", () => {
    const r = wearToday(closet, byId, { today: "2026-06-30" });
    expect(r.looks.map((l) => l.name)).toEqual(["Casual", "Elevated", "Experimental"]);
    expect(new Set(r.looks.map((l) => [...l.itemIds].sort().join())).size).toBe(3);
    for (const l of r.looks) { expect(real(l.items)).toBe(true); expect(l.items.map((i) => i.closetItemId).sort()).toEqual([...l.itemIds].sort()); }
    expect(r.looks[1].itemIds).toEqual(expect.arrayContaining(["trousers", "loafers"]));
  });
  it.each(["worn", "laundry", "washing", "drying", "ready"] as const)("leaves out what is %s", (laundry) => {
    const pool = closet.map((c) => (c.id === "tee 1" || c.id === "trousers" ? { ...c, laundry } : c)), r = wearToday(pool, byId);
    expect(r.looks.length).toBeGreaterThan(0);
    for (const l of r.looks) expect(real(l.items, pool)).toBe(true);
    expect(choices(Object.values(byId), pool, { ownedOnly: true }).some((c) => c.item.closetItemId === "trousers")).toBe(false);
  });
  it("says so when the closet is too small, and invents nothing", () => {
    expect(wearToday([], byId)).toMatchObject({ looks: [], considered: 0 });
    const r = wearToday([own("t", "tee"), own("j", "jeans", { garmentId: undefined })], byId);
    expect(r.looks).toEqual([]); expect(r.left.noShape).toBe(1); expect(r.notes.join(" ")).toMatch(/no clean bottoms/);
    const one = wearToday([own("t", "tee"), own("j", "jeans")], byId);
    expect(one.looks).toHaveLength(1); expect(one.notes.join(" ")).toMatch(/one outfit/);
  });
  it("keeps the asked-for and the locked piece in every outfit, or explains why not", () => {
    const lock = choices([byId.jeans], [closet[3]], { ownedOnly: true })[0].item;
    const r = wearToday(closet, byId, { anchorIds: ["linen"], current: [{ ...lock, locked: true }] });
    expect(r.looks.length).toBeGreaterThan(1);
    for (const l of r.looks) expect(l.itemIds).toEqual(expect.arrayContaining(["linen", "jeans"]));
    const dirty = wearToday(closet.map((c) => (c.id === "linen" ? { ...c, laundry: "laundry" as const } : c)), byId, { anchorIds: ["linen"] });
    expect(dirty.looks).toEqual([]); expect(dirty.notes).toEqual(["linen is not clean right now."]);
  });
  it("leaves the jacket at home in the heat and does not repeat last week", () => {
    const hot = { feels: 34, humidity: 80, rain: 0 };
    for (const l of wearToday(closet, byId, { conditions: hot }).looks.slice(0, 2)) expect(l.itemIds).not.toContain("jacket");
    const first = wearToday(closet, byId, { today: "2026-06-30" }).looks[0].itemIds;
    const next = wearToday(closet, byId, { today: "2026-06-30", wears: [{ id: "w", date: "2026-06-28", closetItemIds: first, garmentIds: [], createdAt: "" }] }).looks[0].itemIds;
    expect([...next].sort()).not.toEqual([...first].sort());
  });
  it("shuffles within the clean closet and keeps locks", () => {
    const locked = { ...choices([byId.jeans], [closet[3]], { ownedOnly: true })[0].item, locked: true };
    let seed = 1; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 20; i++) { const r = shuffleOwned([locked], closet, byId, random); expect(r).not.toBeNull(); expect(r?.some((x) => x.closetItemId === "jeans" && x.locked)).toBe(true); expect(real(r ?? [])).toBe(true); }
    expect(shuffleOwned([], [], byId)).toBeNull();
  });
});
