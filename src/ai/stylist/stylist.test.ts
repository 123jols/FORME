import { describe, expect, it } from "vitest";
import type { GarmentDef, OutfitItem } from "@/contracts";
import { makeItem } from "@/lib/outfit";
import { byId as base, own } from "../../../tests/unit/fixtures";
import { parseRequest } from "./parse";
import { suggest, type StylistInput } from "./plan";

const like = (id: string, from: string, p: Partial<GarmentDef>): GarmentDef => ({ ...base[from], id, name: id, ...p });
const garments = [...Object.values(base),
  like("knit-polo", "tee", { type: "knit polo", formality: 2, tags: ["quiet luxury", "knit"], estimatePHP: [900, 2500] }),
  like("hoodie", "sweat", { type: "zip hoodie", tags: ["streetwear", "hoodie", "oversized"] }),
  like("shorts", "trousers", { type: "relaxed shorts", formality: 0, warmth: 0 }), like("cargo", "jeans", { type: "cargo pants", tags: ["utility", "streetwear"] }),
  like("chelsea", "loafers", { type: "chelsea boots", formality: 2, estimatePHP: [2500, 8000] }),
];
const byId = Object.fromEntries(garments.map((g) => [g.id, g]));
const wearing = ["tee", "jeans", "jacket", "sneakers", "watch"].map((id) => makeItem(byId[id]));
const ask = (text: string, o: Partial<StylistInput> = {}) => suggest({ request: parseRequest(text), current: wearing, garments, closet: [], ...o });
const ids = (items: OutfitItem[]) => items.map((i) => i.garmentId);

describe("reading requests", () => {
  it("Make me a Japanese streetwear outfit.", () => expect(parseRequest("Make me a Japanese streetwear outfit.")).toMatchObject({ styles: ["japanese"], refine: false, want: [], keep: [] }));
  it("Create a clean outfit for university in Cebu.", () => {
    const r = parseRequest("Create a clean outfit for university in Cebu.");
    expect(r).toMatchObject({ styles: ["minimal"], occasion: "university" });
    expect(r.climate?.conditions.feels).toBeGreaterThan(30);
  });
  it("Style my brown leather jacket.", () => expect(parseRequest("Style my brown leather jacket.").anchor).toEqual({ family: "leather jacket", slot: "outerwear", label: "leather jacket", color: "brown", mine: true }));
  it("Make this outfit suitable for hot weather.", () => expect(parseRequest("Make this outfit suitable for hot weather.")).toMatchObject({ refine: true, climate: { label: "hot weather" } }));
  it.each([["Give me a complete outfit under ₱2,500.", 2500], ["outfit below 3k pesos", 3000], ["budget of 1500", 1500], ["PHP 4,000 dinner look", 4000], ["something under 30 degrees", undefined], ["a 90s look", undefined]])("%s", (t, n) => expect(parseRequest(t).budget).toBe(n));
  it("Keep my shoes and change everything else.", () => expect(parseRequest("Keep my shoes and change everything else.")).toMatchObject({ keep: ["shoes"], change: ["top", "bottom", "outerwear", "accessory"], refine: true }));
  it("Make it more oversized.", () => expect(parseRequest("Make it more oversized.")).toMatchObject({ fitShift: 1, refine: true }));
  it("Make it look expensive without spending too much.", () => expect(parseRequest("Make it look expensive without spending too much.")).toMatchObject({ styles: ["luxury"], thrifty: true, refine: true }));
  it("reads what to leave out", () => expect(parseRequest("dinner outfit without sneakers, no jacket and no red")).toMatchObject({ avoid: ["sneakers"], avoidSlots: ["outerwear"], avoidColors: ["red"], occasion: "dinner" }));
  it("reads wanted pieces with their colours", () => expect(parseRequest("black jeans and a white shirt for work").want).toEqual([{ family: "jeans", slot: "bottom", color: "black" }, { family: "shirt", slot: "top", color: "white" }]));
  it("shows nothing understood for nonsense", () => expect(parseRequest("qwerty").understood).toEqual([]));
});

describe("suggestions", () => {
  it.each(["Make me a Japanese streetwear outfit.", "Create a clean outfit for university in Cebu.", "Style my brown leather jacket.", "Make it more oversized.", "Make it look expensive without spending too much.", "Make this outfit suitable for hot weather."])("three complete, different outfits: %s", (text) => {
    const { suggestions } = ask(text);
    expect(suggestions).toHaveLength(3);
    expect(new Set(suggestions.map((s) => JSON.stringify(s.items))).size).toBe(3);
    for (const s of suggestions) {
      const slots = s.items.map((i) => byId[i.garmentId].slot);
      expect(slots).toEqual(expect.arrayContaining(["top", "bottom", "shoes"]));
      expect(s.why.length).toBeGreaterThan(1);
      expect(s.why.join(" ")).not.toMatch(/\b(body|figure|flatter\w*|slim\w*|attractive|sexy)\b/i);
    }
    if (process.env.SHOW) process.stderr.write(`\n${text}\n${suggestions.map((s) => `  ${s.name}: ${s.items.map((i) => `${i.garmentId}/${i.colorId}/${i.fit}`).join(" ")}\n     ${s.why.join(" ")}`).join("\n")}\n`);
  });
  it("keeps the shoes and changes the rest", () => {
    const { suggestions } = ask("Keep my shoes and change everything else.");
    expect(suggestions).toHaveLength(3);
    for (const s of suggestions) { expect(ids(s.items)).toContain("sneakers"); for (const id of ["tee", "jeans", "jacket", "watch"]) expect(ids(s.items)).not.toContain(id); }
  });
  it("respects locks", () => {
    const locked = wearing.map((i) => (i.garmentId === "jeans" ? { ...i, locked: true } : i));
    for (const s of ask("Elegant dinner outfit", { current: locked }).suggestions) expect(s.items.find((i) => i.garmentId === "jeans")).toEqual(locked[1]);
  });
  it("stays inside the budget by the high estimate, or says why not", () => {
    const some = ask("Give me a complete outfit under ₱3,500.").suggestions;
    expect(some.length).toBeGreaterThan(0);
    for (const s of some) expect(s.cost[1]).toBeLessThanOrEqual(3500);
    const none = ask("complete outfit under ₱600");
    expect(none.suggestions).toEqual([]);
    expect(none.notes.join()).toMatch(/lowest is about ₱3,000/);
  });
  it("counts owned clothes as paid", () => {
    const [first] = ask("outfit under ₱600 from my closet", { closet: [own("My tee", "tee"), own("My jeans", "jeans"), own("My shoes", "sneakers")] }).suggestions;
    expect(first).toMatchObject({ cost: [0, 0], owned: 3 });
  });
  it("never offers a wish as owned, not even when it is being tried on", () => {
    const wish = own("Shop tee", "tee", { status: "want" }), closet = [wish, own("My sweat", "sweat"), own("My jeans", "jeans"), own("My shoes", "sneakers")];
    const current = [makeItem(byId.tee, { closetItemId: "Shop tee" }), makeItem(byId.jeans), makeItem(byId.sneakers)];
    const r = ask("outfit from my closet only", { closet, current });
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const s of r.suggestions) { expect(s.items.map((i) => i.closetItemId)).not.toContain("Shop tee"); expect(s).toMatchObject({ cost: [0, 0], owned: s.items.length }); }
  });
  it("goes one step wider", () => {
    const [first] = ask("Make it more oversized.").suggestions;
    for (const i of first.items) if (["top", "bottom", "outerwear"].includes(byId[i.garmentId].slot)) expect(i.fit).toBe("relaxed");
  });
  it("dresses for heat", () => { for (const s of ask("Make this outfit suitable for hot weather.").suggestions) expect(ids(s.items)).not.toContain("jacket"); });
  it("builds around the worn piece, and says when a piece does not exist", () => {
    for (const s of ask("Style my leather jacket.").suggestions) expect(ids(s.items)).toContain("jacket");
    expect(ask("Style my red scarf.").notes.join()).toMatch(/no red scarf/);
  });
  it("is honest with almost nothing in the catalogue", () => {
    const r = ask("Japanese streetwear", { garments: [byId.tee, byId.sneakers], current: [makeItem(byId.tee), makeItem(byId.sneakers)] });
    expect(r.suggestions.every((s) => s.items.length > 0)).toBe(true);
    expect(ask("Japanese streetwear", { garments: [], current: [] })).toMatchObject({ suggestions: [], notes: [expect.stringMatching(/nothing|not enough/)] });
  });
});
