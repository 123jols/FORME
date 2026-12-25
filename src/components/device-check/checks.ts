import type { BodyMeasurements, GarmentDef, OutfitItem, Slot } from "@/contracts";
import { useStageView } from "@/components/shell/stage-view";
import { layoutOf, unitsOf } from "@/lib/closet-space";
import { categoryOf, useLibrary, useWardrobe } from "@/state";
import { useClosetSpace } from "@/state/closet-space";
import { useGarmentStore } from "@/state/garments";
import { estimate } from "@/lib/body";
import { useStageMode } from "@/three/stage/use-mode";
import type { StageControls } from "@/three/types";
import { at, difference, smoothness, stretch, type Smoothness } from "./frames";
import { graphicsMemory, meterLost, type GraphicsMemory } from "./meter";

export type CheckId = "turn" | "clothes" | "body" | "drawers" | "hundred" | "picture" | "recover";
export interface CheckResult { id: CheckId; motion?: Smoothness; /** Short facts in words, with their numbers. */ notes: string[]; failed?: string; graphics: GraphicsMemory | null }
/** What the checks may do with the stage on the page. */
export interface Bench {
  controls: StageControls; canvas: HTMLCanvasElement; box(): DOMRect; signal: AbortSignal;
  wear(items: OutfitItem[]): void; shape(m: BodyMeasurements): void;
}
interface Check { id: CheckId; name: string; about: string; run(b: Bench): Promise<Omit<CheckResult, "id" | "graphics">> }

const stop = (s: AbortSignal) => { if (s.aborted) throw new DOMException("Stopped", "AbortError"); };
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
export const wait = async (ms: number, s: AbortSignal) => { const end = performance.now() + ms; while (performance.now() < end) { stop(s); await frame(); } };
/** Time between pictures while `act` runs. */
export async function gapsDuring(act: () => Promise<void>): Promise<number[]> {
  const gaps: number[] = []; let on = true, last = 0;
  const tick = (t: number) => { if (last) gaps.push(t - last); last = t; if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  try { await act(); } finally { on = false; }
  return gaps;
}
/** Calls `f` with 0..1 once per picture. */
async function glide(ms: number, s: AbortSignal, f: (p: number, t: number) => void): Promise<void> {
  const start = performance.now();
  for (;;) { stop(s); const t = performance.now() - start; if (t >= ms) return; f(t / ms, t); await frame(); }
}
/** React hands the change to the stage, the stage loads it and draws it. */
async function shown(b: Bench): Promise<void> { await frame(); await frame(); await b.controls.ready(); await frame(); await frame(); }

const worn = (g: GarmentDef): OutfitItem => ({ garmentId: g.id, colorId: g.defaultColor, fabric: g.fabric, fit: g.defaultFit, controls: {} });
const wearable = () => useGarmentStore.getState().garments.filter((g) => g.glb);
const SLOTS: Slot[] = ["top", "bottom", "shoes", "outerwear"];
export const firstOutfit = () => SLOTS.flatMap((s) => wearable().filter((g) => g.slot === s).slice(0, 1)).map(worn);
const room = (b: Bench) => { const r = b.box(); useStageView.setState({ clothes: { x: r.x, y: r.y, width: r.width, height: r.height } }); };
const ms = (n: number) => `${Math.round(n)} ms`;

export const CHECKS: Check[] = [
  { id: "turn", name: "Turning", about: "Turns the mannequin for 60 seconds. A phone that gets warm shows it here.", async run(b) {
    const gaps = await gapsDuring(() => glide(60_000, b.signal, (_, t) => b.controls.setYaw(t / 1100, false)));
    b.controls.setYaw(0, false);
    const first = smoothness(stretch(gaps, 10_000, "start")), last = smoothness(stretch(gaps, 10_000, "end"));
    return { motion: smoothness(gaps), notes: [`First 10 seconds: 95% of frames within ${first.p95Ms} ms`, `Last 10 seconds: within ${last.p95Ms} ms`] };
  } },
  { id: "clothes", name: "Changing clothes", about: "Changes one piece 20 times.", async run(b) {
    const all = wearable(), times: number[] = [], seen = new Set<string>(), fresh: number[] = [];
    let items = firstOutfit();
    const gaps = await gapsDuring(async () => {
      for (let i = 0; i < 20; i++) {
        const slot = SLOTS[i % SLOTS.length], choices = all.filter((g) => g.slot === slot);
        if (!choices.length) continue;
        const g = choices[(Math.floor(i / SLOTS.length) + 1) % choices.length], start = performance.now();
        items = [...items.filter((x) => all.find((a) => a.id === x.garmentId)?.slot !== slot), worn(g)];
        b.wear(items); await shown(b); stop(b.signal);
        (seen.has(g.id) ? times : fresh).push(performance.now() - start); seen.add(g.id);
        await wait(250, b.signal);
      }
    });
    const mid = (v: number[]) => at([...v].sort((x, y) => x - y), 0.5), notes = [];
    if (fresh.length) notes.push(`A piece seen for the first time: ${ms(mid(fresh))}, slowest ${ms(Math.max(...fresh))} (${fresh.length} changes)`);
    if (times.length) notes.push(`A piece seen before: ${ms(mid(times))}, slowest ${ms(Math.max(...times))} (${times.length} changes)`);
    return { motion: smoothness(gaps), notes };
  } },
  { id: "body", name: "Changing the body", about: "Moves height and weight up and down for 8 seconds.", async run(b) {
    const gaps = await gapsDuring(() => glide(8000, b.signal, (p) => { const k = Math.sin(p * Math.PI * 4); b.shape(estimate(172 + 14 * k, 66 + 16 * k, 0.2, "regular")); }));
    return { motion: smoothness(gaps), notes: [] };
  } },
  { id: "drawers", name: "Drawers", about: "Opens your own drawers one after another.", async run(b) {
    const units = unitsOf(layoutOf(useLibrary.getState())).slice(0, 6), space = useClosetSpace.getState();
    try {
      useStageMode.setState({ mode: "closet" }); room(b); space.enter();
      await wait(1500, b.signal); await b.controls.ready(); await wait(1000, b.signal);
      const gaps = await gapsDuring(async () => { for (const u of units) { useClosetSpace.getState().setOpen(u.id); await wait(1100, b.signal); } });
      return { motion: smoothness(gaps), notes: [`${units.length} opened, ${useLibrary.getState().closet.length} things inside`] };
    } finally { space.leave(); useStageView.setState({ clothes: null }); useStageMode.setState({ mode: "rail" }); await frame(); }
  } },
  { id: "hundred", name: "100 pieces on the rail", about: "Fills the rail with copies and moves through all of them.", async run(b) {
    const before = useGarmentStore.getState(), tops = wearable().filter((g) => categoryOf(g) === "top");
    if (!tops.length) return { notes: [], failed: "There is no top with a 3D shape." };
    // Copies exist only in this page's memory and are gone afterwards.
    const extra = Array.from({ length: Math.max(0, 100 - tops.length) }, (_, i): GarmentDef => { const g = tops[i % tops.length]; return { ...g, id: `${g.id}--${i}`, defaultColor: g.colors[i % g.colors.length].id }; });
    const garments = [...before.garments, ...extra];
    try {
      useGarmentStore.setState({ garments, byId: Object.fromEntries(garments.map((g) => [g.id, g])) });
      useWardrobe.getState().openAt("top"); useWardrobe.setState({ display: "rack" }); room(b);
      await wait(4000, b.signal); await b.controls.ready();
      const n = tops.length + extra.length - 1, gaps = await gapsDuring(() => glide(12_000, b.signal, (p) => useWardrobe.getState().setIndex(p * n)));
      return { motion: smoothness(gaps), notes: [`${n + 1} pieces`] };
    } finally {
      useWardrobe.getState().close(); useStageView.setState({ clothes: null });
      useGarmentStore.setState({ garments: before.garments, byId: before.byId }); await frame();
    }
  } },
  { id: "picture", name: "Saving a picture", about: "Makes a picture of 2048 by 2560 pixels.", async run(b) {
    const start = performance.now(), blob = await b.controls.capture({ width: 2048, height: 2560 }), made = await createImageBitmap(blob), size = `${made.width} by ${made.height}`;
    made.close();
    return { notes: [`${size} in ${((performance.now() - start) / 1000).toFixed(1)} seconds, ${(blob.size / 1e6).toFixed(1)} MB`], ...(size === "2048 by 2560" ? {} : { failed: "The picture is smaller than asked." }) };
  } },
  { id: "recover", name: "Coming back", about: "Takes the graphics memory away, as phones do, and waits for the mannequin to return.", async run(b) {
    const gl = b.canvas.getContext("webgl2"), lose = gl?.getExtension("WEBGL_lose_context");
    if (!lose) return { notes: [], failed: "This browser cannot simulate it." };
    b.controls.setYaw(0, false); await wait(600, b.signal);
    const look = async () => {
      const m = await createImageBitmap(await b.controls.capture({ width: 240, height: 300, view: "front", samples: 16 })), c = document.createElement("canvas"); c.width = 240; c.height = 300;
      const g = c.getContext("2d", { willReadFrequently: true });
      if (!g) throw new Error("No canvas for comparing.");
      g.drawImage(m, 0, 0); m.close(); const d = g.getImageData(0, 0, 240, 300).data; c.width = c.height = 0; return d;
    };
    const was = await look(), start = performance.now();
    const event = (name: string) => new Promise<boolean>((r) => { b.canvas.addEventListener(name, () => r(true), { once: true }); setTimeout(r, 8000, false); });
    const lost = event("webglcontextlost"); lose.loseContext();
    if (!(await lost)) return { notes: [], failed: "The browser did not take it away." };
    meterLost();
    await wait(300, b.signal);
    const back = event("webglcontextrestored"); lose.restoreContext();
    if (!(await back)) return { notes: [], failed: "The browser did not give it back." };
    await wait(500, b.signal); await b.controls.ready();
    const off = difference(was, await look()), seconds = ((performance.now() - start) / 1000).toFixed(1);
    return off < 4 ? { notes: [`Same picture again after ${seconds} seconds`] } : { notes: [`Difference ${off.toFixed(1)} of 255`], failed: "The mannequin did not come back as it was." };
  } },
];
export const measured = async (c: Check, b: Bench): Promise<CheckResult> => {
  try { const r = await c.run(b); return { id: c.id, ...r, graphics: graphicsMemory() }; } catch (e) {
    if (b.signal.aborted) throw e;
    return { id: c.id, notes: [], failed: e instanceof Error ? e.message : "It stopped with an error.", graphics: graphicsMemory() };
  }
};
