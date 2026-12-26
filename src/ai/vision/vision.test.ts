import { describe, expect, it } from "vitest";
import { hashDistance, imageHash, sameLook } from "./hash";
import { findPrint, inkMap, placement, bodyOf } from "./print";
import { checkPhoto, touchesEdge } from "./quality";
import { components, dropSpecks, guide, resample } from "./saliency";
import { describeTags } from "./suggest";
import type { Guess, Group } from "./tag";

type Paint = (x: number, y: number) => [number, number, number];
const picture = (w: number, h: number, f: Paint) => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) data.set([...f(i % w, Math.floor(i / w)), 255], i * 4); return { data, width: w, height: h }; };
/** A flat tee: body 60..140 wide, sleeves out to 30 and 170 near the top. */
const W = 200, H = 220, inTee = (x: number, y: number) => y >= 20 && y < 200 && ((x >= 60 && x < 140) || (y < 70 && x >= 30 && x < 170));
const alpha = Uint8ClampedArray.from({ length: W * H }, (_, i) => (inTee(i % W, Math.floor(i / W)) ? 255 : 0));
const inPrint = (x: number, y: number) => x >= 80 && x < 120 && y >= 80 && y < 110;
const tee = picture(W, H, (x, y) => (!inTee(x, y) ? [240, 240, 240] : inPrint(x, y) ? [220, 40, 40] : [40 + y / 10, 42 + y / 10, 48 + y / 10]));

describe("print", () => {
  it("reads the body without the sleeves", () => { const b = bodyOf(alpha, W, H); expect(b?.left).toBe(60); expect(b?.width).toBe(80); expect(b?.top).toBe(20); });
  it("finds the print and measures where it sits", () => {
    const ink = inkMap(tee, alpha), { box } = findPrint(ink, alpha, W, H), body = bodyOf(alpha, W, H);
    if (!box || !body) throw new Error("nothing found");
    const at = placement(box, body, W, H);
    expect(at.x).toBeCloseTo(0.5, 1); expect(at.y).toBeCloseTo((95 - 20) / 180, 1); expect(at.scale).toBeGreaterThan(0.48); expect(at.scale).toBeLessThan(0.58);
  });
  it("finds nothing on plain cloth with a gentle shadow", () => { const plain = picture(W, H, (_, y) => [100 + y / 8, 100 + y / 8, 110 + y / 8]); expect(findPrint(inkMap(plain, alpha), alpha, W, H).box).toBeNull(); });
});

describe("repeated photos", () => {
  it("recognises a smaller, brighter copy and not another garment", () => {
    // Light from one side, as in every photo. In a perfectly symmetric drawing half of the waves are zero and rounding decides their bits.
    const lit = picture(W, H, (x, y) => { const i = (y * W + x) * 4, k = 0.7 + (0.3 * x) / W + (0.1 * y) / H; return [tee.data[i] * k, tee.data[i + 1] * k, tee.data[i + 2] * k]; });
    const again = resample({ ...lit, data: lit.data.map((v, i) => (i % 4 === 3 ? v : v + 12)) }, 150, 165), other = picture(W, H, (x, y) => (Math.floor(y / 25) % 2 ? [200, 200, 200] : x > 100 ? [20, 20, 20] : [90, 90, 90]));
    expect(sameLook(imageHash(lit), imageHash(again))).toBe(true); expect(sameLook(imageHash(lit), imageHash(other))).toBe(false);
  });
  it("never matches a missing fingerprint", () => { expect(sameLook(undefined, "0".repeat(16))).toBe(false); expect(hashDistance("", "")).toBe(64); });
});

describe("photo quality", () => {
  it("says dark and blurred", () => { expect(checkPhoto(picture(500, 500, () => [20, 20, 20]))).toEqual(["dark", "blurred"]); });
  it("sees a garment that leaves the picture", () => { expect(touchesEdge(alpha, W, H)).toBe(false); expect(touchesEdge(new Uint8ClampedArray(100).fill(255), 10, 10)).toBe(true); });
});

describe("cutout", () => {
  it("keeps a pair and drops specks", () => {
    const a = Uint8ClampedArray.from({ length: 900 }, (_, i) => { const x = i % 30, y = Math.floor(i / 30); return (x > 2 && x < 12 && y > 5 && y < 25) || (x > 17 && x < 27 && y > 5 && y < 25) || (x === 15 && y === 1) ? 255 : 0; }), kept = dropSpecks(a, 30, 30);
    expect(components((i) => kept[i] > 0, 30, 30).parts).toHaveLength(2);
  });
  it("leaves an even mask as it is", () => { const { a, b } = guide(new Float32Array(400).fill(0.5), picture(20, 20, (x) => [x * 9, 0, 0]), 3); expect(Math.max(...a.map(Math.abs))).toBeLessThan(0.01); expect(Math.min(...b)).toBeCloseTo(0.5, 2); });
});

describe("suggestions", () => {
  const says = (table: Partial<Record<Group, [string, number][]>>) => (g: Group): Guess[] => [...(table[g] ?? []).map(([id, score]) => ({ id, score })), { id: "none", score: 0 }];
  it("leaves unsure details out", () => { const t = describeTags(says({ KINDS: [["sweatshirt", 0.9]], NECKLINES: [["crew", 0.5]], PATTERNS: [["stripes", 0.4]] })); expect(t.kind?.id).toBe("sweatshirt"); expect(t.neckline).toBeUndefined(); expect(t.pattern).toBeUndefined(); });
  it("lets the collar decide between a tee and a polo", () => { const t = describeTags(says({ KINDS: [["tee", 0.56], ["polo", 0.34]], NECKLINES: [["collar", 0.98]] })); expect(t.kind?.id).toBe("polo"); expect(t.sure).toBe(false); });
  it("lets the details decide between a wide shirt and a light jacket", () => {
    const whole = says({ KINDS: [["bomber", 0.5], ["shirt", 0.2]] }), cut = (kind: string, neck: string) => says({ KINDS: [[kind, 0.5]], NECKLINES: [[neck, 0.97]] });
    expect(describeTags(cut("shirt", "collar"), whole).kind?.id).toBe("shirt"); expect(describeTags(cut("shirt", "collar"), whole).sure).toBe(false);
    expect(describeTags(cut("shirt", "hood"), whole).kind?.id).toBe("bomber"); expect(describeTags(cut("bomber", "collar"), whole).kind?.id).toBe("bomber");
    expect(describeTags(cut("shirt", "collar"), says({ KINDS: [["bomber", 0.95]] })).kind?.id).toBe("bomber");
  });
  it("claims nothing when it sees no clothes", () => { expect(describeTags(says({ KINDS: [["none", 0.9]] })).kind).toBeNull(); });
});
