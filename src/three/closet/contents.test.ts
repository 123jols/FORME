import { describe, expect, it } from "vitest";
import type { ClosetItem } from "@/contracts";
import { foldShape, layUnit } from "./contents";
import { planCloset } from "./layout";

const item = (id: string, o: Partial<ClosetItem> = {}): ClosetItem => ({ id, name: id, slot: "top", type: "T-shirt", colors: ["#224466"], season: [], occasions: [], worn: [], laundry: "clean", favorite: false, createdAt: "", ...o });
const plan = planCloset((["rail", "drawer", "shelf", "cabinet", "tray", "bag", "basket", "favorites"] as const).map((kind, order) => ({ id: kind, kind, order })));

describe("folded shapes", () => {
  it("reads the kind of garment from its own words", () => {
    const f = (type: string, slot: ClosetItem["slot"] = "top") => foldShape({ type, slot, name: "x" });
    expect([f("T-shirt"), f("short sleeve tee"), f("polo shirt"), f("hoodie"), f("sweatshirt"), f("wide-leg denim", "bottom"), f("cargo shorts", "bottom"), f("socks")])
      .toEqual(["tee", "tee", "shirt", "hoodie", "knit", "trousers", "shorts", "small"]);
  });
});
describe("contents", () => {
  it("shows every piece up to the capacity, once, inside its unit", () => {
    for (const cell of plan.cells.values()) {
      const things = Array.from({ length: 12 }, (_, i) => item(`i${i}`, cell.kind === "cabinet" ? { slot: "shoes", type: "sneakers" } : cell.kind === "tray" ? { slot: "accessory", type: i ? "watch" : "ring" } : {}));
      const { items } = layUnit(cell, things, 9, {});
      expect(new Set(items.map((p) => p.item.id)).size).toBe(9);
      for (const p of items) {
        expect(p.at.x).toBeGreaterThan(cell.x); expect(p.at.x).toBeLessThan(cell.x + cell.w);
        expect(p.at.y).toBeGreaterThanOrEqual(cell.y); expect(p.at.y).toBeLessThan(cell.y + cell.h);
      }
    }
  });
  it("keeps a cap in the tray behind the front and away from the other things", () => {
    const cell = plan.cells.get("tray")!, { items } = layUnit(cell, [item("cap", { slot: "accessory", type: "cap" }), ...Array.from({ length: 14 }, (_, i) => item(`w${i}`, { slot: "accessory", type: "watch" }))], 18, {});
    const cap = items.find((p) => p.item.id === "cap")!;
    expect(cap.at.z + 0.14).toBeLessThan(-0.02);
    for (const p of items) if (p !== cap) expect(Math.abs(p.at.x - cap.at.x) > 0.14 || Math.abs(p.at.z - cap.at.z) > 0.14).toBe(true);
  });
  it("keeps the owner's colour and offers a free place even when empty", () => {
    const l = layUnit(plan.cells.get("drawer")!, [item("a", { colors: ["#AA3311"] })], 24, {});
    expect(l.items[0].hex).toBe("#AA3311");
    expect(l.next.at.x).not.toBeCloseTo(l.items[0].at.x);
    expect(layUnit(plan.cells.get("shelf")!, [], 24, {}).items).toEqual([]);
  });
  it("never swaps in another garment: without a 3D shape a shoe is its own photo", () => {
    expect(layUnit(plan.cells.get("cabinet")!, [item("s", { slot: "shoes", type: "sneakers", garmentId: "gone" })], 12, {}).items[0].how).toBe("card");
  });
});
