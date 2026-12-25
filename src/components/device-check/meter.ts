/**
 * What this page asks the graphics card to hold. Browsers do not tell, so the calls that reserve memory are counted.
 * Small driver overhead and the canvas itself are not in it.
 */
export interface GraphicsMemory { bufferMB: number; textureMB: number; /** Highest total so far. */ peakMB: number }

const BYTES: Record<number, number> = {
  0x8058: 4, 0x8c43: 4, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x822e: 4, 0x8230: 8, 0x8c3a: 4, 0x8c3d: 4,
  0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x1908: 4, 0x1907: 3,
};
let counts: { buffers: number; textures: number; peak: number; size: WeakMap<object, number> } | null = null;

/** Must run before the first 3D canvas is made. Safe to call again. */
export function installMeter(): void {
  if (counts || typeof WebGL2RenderingContext === "undefined") return;
  const c = (counts = { buffers: 0, textures: 0, peak: 0, size: new WeakMap<object, number>() }), P = WebGL2RenderingContext.prototype;
  const bound = new Map<string, WeakRef<object> | null>();
  let unit = 0;
  const put = (kind: "buffers" | "textures", key: string, bytes: number) => {
    const o = bound.get(key)?.deref();
    if (!o) return;
    c[kind] += bytes - (c.size.get(o) ?? 0); c.size.set(o, bytes); c.peak = Math.max(c.peak, c.buffers + c.textures);
  };
  const drop = (kind: "buffers" | "textures", o: object | null) => { if (o) { c[kind] -= c.size.get(o) ?? 0; c.size.delete(o); } };
  const wrap = (name: string, before: (a: unknown[]) => void) => {
    const methods = P as unknown as Record<string, (...a: unknown[]) => unknown>, f = methods[name];
    methods[name] = function (this: unknown, ...a: unknown[]) { before(a); return f.apply(this, a); };
  };
  const hold = (key: string, o: unknown) => bound.set(key, o ? new WeakRef(o as object) : null);
  const cube = (t: unknown) => (t === 0x8513 ? 6 : 1), face = (t: unknown) => (Number(t) >= 0x8515 && Number(t) <= 0x851a ? 0x8513 : t);
  const mips = (levels: unknown) => (Number(levels) > 1 ? 4 / 3 : 1);
  wrap("bindBuffer", ([t, o]) => hold(`b${t}`, o));
  wrap("bufferData", ([t, d]) => put("buffers", `b${t}`, typeof d === "number" ? d : ArrayBuffer.isView(d) || d instanceof ArrayBuffer ? d.byteLength : 0));
  wrap("deleteBuffer", ([o]) => drop("buffers", o as object | null));
  wrap("activeTexture", ([u]) => { unit = Number(u); });
  wrap("bindTexture", ([t, o]) => hold(`t${unit}:${t}`, o));
  wrap("texStorage2D", ([t, levels, f, w, h]) => put("textures", `t${unit}:${t}`, Number(w) * Number(h) * (BYTES[Number(f)] ?? 4) * cube(t) * mips(levels)));
  wrap("texStorage3D", ([t, levels, f, w, h, d]) => put("textures", `t${unit}:${t}`, Number(w) * Number(h) * Number(d) * (BYTES[Number(f)] ?? 4) * mips(levels)));
  // The long form only; three.js always reserves pictures with texStorage2D.
  wrap("texImage2D", (a) => { if (a.length >= 9 && a[1] === 0) { const t = face(a[0]); put("textures", `t${unit}:${t}`, Number(a[3]) * Number(a[4]) * (BYTES[Number(a[2])] ?? 4) * cube(t)); } });
  wrap("deleteTexture", ([o]) => drop("textures", o as object | null));
  wrap("bindRenderbuffer", ([, o]) => hold("r", o));
  wrap("renderbufferStorage", ([, f, w, h]) => put("textures", "r", Number(w) * Number(h) * (BYTES[Number(f)] ?? 4)));
  wrap("renderbufferStorageMultisample", ([, n, f, w, h]) => put("textures", "r", Number(w) * Number(h) * Math.max(1, Number(n)) * (BYTES[Number(f)] ?? 4)));
  wrap("deleteRenderbuffer", ([o]) => drop("textures", o as object | null));
}
const mb = (n: number) => Math.round(n / 1e5) / 10;
export const graphicsMemory = (): GraphicsMemory | null => counts && { bufferMB: mb(counts.buffers), textureMB: mb(counts.textures), peakMB: mb(counts.peak) };
/** After a lost context the browser has already freed everything. */
export function meterLost(): void { if (counts) { counts.buffers = counts.textures = 0; counts.size = new WeakMap(); } }
