import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { MeshPhysicalMaterial, Texture } from "three";
import { dressMaterial, FABRICS, partLook, readLook } from "./materials";

const item = { fabric: "leather", hex: "#808080" } as const;
describe("partLook", () => {
  it("leaves the slot table in charge when the file has no look", () => {
    expect(partLook("main", item)).toBe(item);
    expect(partLook("sole", item).fabric).toBe("rubber");
  });
  it("prefers a fixed colour, then a tint of the garment colour", () => {
    expect(partLook("sole", item, { hex: "#aa7744", fabric: "rubber" })).toMatchObject({ hex: "#aa7744", fabric: "rubber" });
    expect(partLook("sole", item, { tint: 0 })).toMatchObject({ hex: "#000000", fabric: "leather" });
  });
  it("carries a lining colour", () => {
    expect(partLook("main", item, readLook({ inside: "#201a17" }))).toMatchObject({ hex: "#808080", fabric: "leather", inside: "#201a17" });
  });
  it("ignores unknown fabrics and wrong types", () => {
    expect(readLook({ fabric: "gold", rough: "1", opacity: 0.2 })).toMatchObject({ fabric: undefined, rough: undefined, opacity: 0.2 });
    expect(readLook(undefined)).toBeUndefined();
  });
});

describe("fabrics", () => {
  it("have their maps on disk, or are marked plain and ask for none", () => {
    for (const [id, f] of Object.entries(FABRICS)) for (const k of ["normal", "rough", "albedo"]) expect(existsSync(`public/assets/fabrics/${id}/${k}.webp`), `${id}/${k}`).toBe(!f.plain);
  });
  it("lose their maps when changed to a plain one", async () => {
    const m = new MeshPhysicalMaterial({ map: new Texture(), normalMap: new Texture(), roughnessMap: new Texture() });
    await dressMaterial(m, { fabric: "metal", hex: "#ffffff" }, 1);
    expect([m.map, m.normalMap, m.roughnessMap]).toEqual([null, null, null]);
  });
});
