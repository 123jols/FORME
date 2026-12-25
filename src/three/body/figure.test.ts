import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { BufferGeometry, Group, MeshBasicMaterial, SkinnedMesh } from "three";
import { describe, expect, it, vi } from "vitest";
import type { OutfitItem } from "@/contracts";
import type { Wardrobe } from "../types";
import { parseBody } from "./data";
import { Figure } from "./figure";

vi.mock("@/state/garments", () => ({ getGarments: () => Promise.resolve({ byId: {
  jeans: { id: "jeans", slot: "bottom", type: "wide-leg denim", glb: "j" }, slacks: { id: "slacks", slot: "bottom", type: "trousers", glb: "s" }, skirt: { id: "skirt", slot: "bottom", type: "skirt", glb: "k" },
} }) }));
const dir = "public/assets/body", zip = gunzipSync(readFileSync(`${dir}/body.bin.gz`));
const data = parseBody(JSON.parse(readFileSync(`${dir}/body.json`, "utf8")), zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer);
const item = (garmentId: string): OutfitItem => ({ garmentId, colorId: "a", fabric: "denim" as OutfitItem["fabric"], fit: "regular", controls: {} });

/** A figure whose clothes come and go only when the test says so. */
function setup() {
  const group = new Group(), cloth = new Map<string, MeshBasicMaterial>();
  const wardrobe: Wardrobe = { group, hidden: new Uint8Array(data.vertexCount), lift: 0, update: () => Promise.resolve(), bodyChanged: () => undefined, dispose: () => undefined };
  const figure = new Figure(data, { invalidate: () => undefined, onHidden: () => undefined, anisotropy: 1, reducedMotion: false });
  // Head, neck and hands are drawn finer than the rest, so the full count comes from the body before anything is left out.
  const all = figure.mesh.geometry.drawRange.count;
  figure.setWardrobe(wardrobe); figure.setPose("pocket");
  return {
    figure, run: () => { for (let i = 0; i < 200; i++) figure.tick(1 / 60); },
    /** All of the body is drawn: no finger left out, nothing cut at a pocket. */
    whole: () => figure.mesh.geometry.drawRange.count === all,
    show(id: string, solid = true) {
      let m = cloth.get(id);
      if (!m) { cloth.set(id, m = new MeshBasicMaterial()); const g = new Group(); g.userData.garmentId = id; g.add(new SkinnedMesh(new BufferGeometry(), m)); group.add(g); }
      m.transparent = !solid;
    },
    drop(id: string) { cloth.delete(id); group.children.filter((g) => g.userData.garmentId === id).forEach((g) => group.remove(g)); },
  };
}

describe("a hand in a pocket", () => {
  it("leaves the body whole while the trousers are only asked for, and while they are see-through", async () => {
    const s = setup();
    await s.figure.setItems([item("jeans")]); s.run(); expect(s.whole()).toBe(true);
    s.show("jeans", false); s.run(); expect(s.whole()).toBe(true);
    s.show("jeans"); s.run(); expect(s.whole()).toBe(false);
  });
  it("gives the hand and leg back in the same frame in which the trousers start to go", async () => {
    const s = setup();
    await s.figure.setItems([item("jeans")]); s.show("jeans"); s.run();
    await s.figure.setItems([]); s.show("jeans", false); s.figure.tick(1 / 60);
    expect(s.whole()).toBe(true);
    s.drop("jeans"); s.run(); expect(s.whole()).toBe(true);
  });
  it("stays in the pocket of the old trousers until the new ones are there", async () => {
    const s = setup();
    await s.figure.setItems([item("jeans")]); s.show("jeans"); s.run();
    await s.figure.setItems([item("slacks")]); s.run(); expect(s.whole()).toBe(false);
    s.show("slacks"); s.drop("jeans"); s.figure.tick(1 / 60); expect(s.whole()).toBe(false);
  });
  it("never goes into a skirt, and a capture follows the clothes too", async () => {
    const s = setup();
    await s.figure.setItems([item("skirt")]); s.show("skirt"); s.figure.settle(); expect(s.whole()).toBe(true);
    s.drop("skirt"); await s.figure.setItems([item("jeans")]); s.show("jeans"); s.figure.settle(); expect(s.whole()).toBe(false);
  });
});
