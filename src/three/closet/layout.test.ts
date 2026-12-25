import { describe, expect, it } from "vitest";
import { along, INNER, pile, planCloset, shareHeights, UNIT, type UnitIn } from "./layout";
import type { StorageKind } from "@/contracts";

const make = (kinds: Partial<Record<StorageKind, number>>): UnitIn[] =>
  Object.entries(kinds).flatMap(([kind, n]) => Array.from({ length: n }, (_, i) => ({ id: `${kind}${i}`, kind: kind as StorageKind, order: i })));
const standard = make({ rail: 1, drawer: 6, shelf: 3, cabinet: 1, tray: 1, bag: 1, basket: 1, favorites: 1 });

describe("closet plan", () => {
  it("gives every unit its place, without overlaps, inside the panels", () => {
    for (const units of [standard, make({ drawer: 19, shelf: 9, rail: 3, basket: 4, tray: 5 }), make({ shelf: 1 }), make({ basket: 1 }), make({ favorites: 2, tray: 1 })]) {
      const p = planCloset(units);
      expect([...p.cells.keys()].sort()).toEqual(units.map((u) => u.id).sort());
      for (const c of p.columns) {
        let y = UNIT.plinth;
        for (const cell of c.cells) { expect(cell.y).toBeGreaterThanOrEqual(y + UNIT.shelf - 1e-6); y = cell.y + cell.h; }
        expect(y).toBeLessThanOrEqual(UNIT.height - UNIT.shelf + 1e-6);
      }
      p.columns.slice(1).forEach((c, i) => expect(c.x).toBeCloseTo(p.columns[i].x + p.columns[i].w + UNIT.side));
    }
  });
  it("keeps baskets apart and inside their bay", () => {
    const p = planCloset(make({ rail: 1, basket: 2 })), [a, b] = ["basket0", "basket1"].map((id) => p.cells.get(id)!), bay = p.columns[0];
    expect(b.x + b.w).toBeLessThan(a.x); expect(b.x).toBeGreaterThan(bay.x); expect(a.x + a.w).toBeLessThan(bay.x + bay.w);
  });
  it("makes the standard closet three columns, drawers read downwards under the tray", () => {
    const p = planCloset(standard), y = (id: string) => p.cells.get(id)!.y;
    expect(p.columns).toHaveLength(3);
    expect(y("drawer0")).toBeGreaterThan(y("drawer5"));
    expect(y("tray0")).toBeGreaterThan(y("drawer0"));
    expect(p.right).toBe(UNIT.right);
  });
  it("adds a column for more drawers", () => {
    expect(planCloset(make({ drawer: 20 })).columns.length).toBeGreaterThan(planCloset(make({ drawer: 6 })).columns.length);
  });
  it("shares heights within their limits", () => {
    expect(shareHeights(["drawer", "drawer", "favorites"], INNER)[0]).toBeLessThanOrEqual(0.215 + 1e-9);
    expect(shareHeights(["cabinet", "shelf", "shelf", "shelf", "bag"], INNER).reduce((a, b) => a + b, 0) + 4 * UNIT.shelf).toBeCloseTo(INNER);
  });
  it("handles an empty closet", () => { expect(planCloset([]).columns).toHaveLength(0); });
});

describe("piles", () => {
  const o = { w: 0.74, h: 0.13, d: 0.5, size: { w: 0.235, d: 0.35 }, cascade: 0.024 };
  it("stays inside the drawer with any number of pieces", () => {
    for (const count of [0, 1, 4, 9, 24]) {
      const { spots, press } = pile({ ...o, thick: new Array<number>(count).fill(0.024) });
      expect(spots).toHaveLength(count);
      for (const s of spots) {
        expect(Math.abs(s.x) + o.size.w / 2).toBeLessThan(o.w / 2 + 0.006);
        expect(Math.abs(s.z) + o.size.d / 2).toBeLessThan(o.d / 2 + 0.006);
        expect(s.y + 0.024 * press).toBeLessThanOrEqual(o.h + 1e-9);
      }
    }
  });
  it("keeps every pile in its column when pieces are added", () => {
    const at = (count: number) => pile({ ...o, thick: new Array<number>(count).fill(0.02) }).spots[1].x;
    expect(at(2)).toBe(at(7));
  });
  it("spreads evenly and squeezes when crowded", () => {
    expect(along(3, 1, 0.1)).toEqual([-0.1, 0, 0.1]);
    expect(along(21, 1, 0.1)[0]).toBeCloseTo(-0.5);
  });
});
