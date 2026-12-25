import { describe, expect, it } from "vitest";
import type { ClosetItem } from "@/contracts";
import { applyFilters, byColor, colorFamily } from "./filter";

const item = (id: string, p: Partial<ClosetItem>): ClosetItem => ({
  id, name: id, slot: "top", type: "shirt", colors: [], season: [], occasions: [], worn: [], laundry: "clean", favorite: false, createdAt: "2026-01-01", ...p,
});
describe("closet filters", () => {
  it("names the color families people would expect", () => {
    expect(["#ffffff", "#151515", "#9a9b9c", "#6b4a35", "#3f7d4e", "#2c62c9", "#e8a9b8"].map(colorFamily)).toEqual(["light", "dark", "neutral", "warm", "green", "blue", "pink"]);
  });
  it("combines filters and matches any of an item's colors", () => {
    const list = [item("a", { colors: ["#ffffff", "#2c62c9"], brand: "X" }), item("b", { slot: "shoes", colors: ["#2c62c9"] }), item("c", { colors: ["#151515"] })];
    expect(applyFilters(list, { color: "blue", slot: "top" }).map((x) => x.id)).toEqual(["a"]);
    expect(applyFilters(list, {})).toHaveLength(3);
  });
  it("sorts light to dark and puts pieces without a color last", () => {
    expect(byColor([item("none", {}), item("black", { colors: ["#111111"] }), item("blue", { colors: ["#2c62c9"] }), item("white", { colors: ["#fafafa"] })]).map((x) => x.id))
      .toEqual(["white", "blue", "black", "none"]);
  });
});
