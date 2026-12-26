import type { StageCapture } from "@/contracts";
import type { StageEngine } from "./stage/engine";
import { VIEW_YAW, type StageControls, type StageRect, type TurntableOptions } from "./types";

const CLIPS = ["video/mp4;codecs=avc1.640028", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
const clipTypes = () => (typeof MediaRecorder === "undefined" ? [] : CLIPS.filter((t) => MediaRecorder.isTypeSupported(t)));

async function toPng(d: ImageData): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = d.width; c.height = d.height;
  c.getContext("2d")?.putImageData(d, 0, 0);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The picture could not be written."))), "image/png"));
}

/** The stage as the rest of the app sees it. `canvas` gives the live picture's place on the page. */
export function createStageControls(engine: StageEngine, canvas: HTMLCanvasElement, setInsets: StageControls["setInsets"]): StageControls {
  const bounds = (o: StageCapture) => engine.captureBoxes(o);
  return {
    async capture(o) { await engine.ready(); return toPng(await engine.capture(o, o.samples)); },
    async cutout(o) { await engine.ready(); return toPng(await engine.cutout(o)); },
    bounds,
    anchors(o) {
      const seen = engine.seen(o);
      return Object.fromEntries(Object.entries(bounds(o)).map(([k, b]) => {
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        return [k, { x, y, visible: seen.has(k) && x >= 0 && x <= 1 && y >= 0 && y <= 1 }];
      }));
    },
    screenBounds(id?: string) {
      const c = canvas.getBoundingClientRect(), r: Record<string, StageRect> = {};
      for (const [k, v] of Object.entries(engine.boxes(c.width, c.height, undefined, id)))
        r[k] = { x: c.x + v.x * c.width, y: c.y + v.y * c.height, width: v.width * c.width, height: v.height * c.height };
      return r;
    },
    tapeLine(key, id) {
      const c = canvas.getBoundingClientRect();
      return engine.tapeLine(key, c.width, c.height, id).map((p) => ({ x: c.x + p.x * c.width, y: c.y + p.y * c.height }));
    },
    railBounds() {
      const c = canvas.getBoundingClientRect();
      return Object.fromEntries(Object.entries(engine.railBoxes()).map(([k, v]) => [k, { x: c.x + v.x * c.width, y: c.y + v.y * c.height, width: v.width * c.width, height: v.height * c.height }]));
    },
    setView: (v, animate) => engine.turnTo(VIEW_YAW[v], animate),
    resetFraming: () => engine.resetFraming(),
    setInsets,
    yaw: () => engine.yaw.value,
    setYaw: (r, animate) => engine.turnTo(r, animate),
    rotateBy: (r, animate) => engine.turnTo(engine.yaw.target + r, animate),
    zoomBy: (f) => engine.zoomBy(f),
    projectHeight(id) {
      const b = canvas.getBoundingClientRect(), s = engine.currentShot, f = engine.figure(id);
      if (!s || !f) return { floor: b.bottom, crown: b.top, pxPerCm: b.height / 172 };
      const ppm = Math.exp(s.scale), mid = b.y + b.height * (0.5 + s.shiftY), at = (m: number) => mid - (m - s.y) * ppm;
      return { floor: at(0), crown: at(f.height + (f.wardrobe?.lift ?? 0)), pxPerCm: ppm / 100 };
    },
    quality: () => ({ level: engine.quality.level, settings: engine.quality.settings, target: engine.quality.target }),
    setOpening: (p) => engine.setOpening(p),
    ready: () => engine.ready(),
    canRecord: () => clipTypes().length > 0 && typeof HTMLCanvasElement.prototype.captureStream === "function",
    recordTurntable: (o) => recordTurntable(engine, o),
    measure(id) {
      const f = engine.figure(id);
      if (!f) throw new Error("No such figure on the stage.");
      return f.measure();
    },
  };
}

/** Every frame is rendered in full first, so a slow computer still gives a smooth clip. */
async function recordTurntable(engine: StageEngine, o: TurntableOptions): Promise<Blob> {
  const types = clipTypes(), check = () => { if (o.signal?.aborted) throw new DOMException("Recording stopped", "AbortError"); };
  if (!types.length) throw new Error("This browser cannot record video.");
  await engine.ready();
  const fps = 30, n = Math.max(24, Math.round(o.seconds * fps)), start = engine.yaw.value, frames: ImageBitmap[] = [];
  const c = document.createElement("canvas"); c.width = o.width - (o.width % 2); c.height = o.height - (o.height % 2);
  const g = c.getContext("2d");
  if (!g) throw new Error("This browser cannot record video.");
  try {
    for (let i = 0; i < n; i++) {
      check();
      frames.push(await createImageBitmap(await engine.capture({ width: c.width, height: c.height, yaw: start + (i / n) * Math.PI * 2 }, 16)));
      o.onProgress?.((i + 1) / n);
    }
    // Some browsers claim an encoder that then writes nothing, so the next format gets its turn.
    for (const type of types) {
      const clip = await film(c, g, frames, fps, type, o.signal);
      check();
      if (clip.size > 0) return clip;
    }
    throw new Error("This browser could not write the video.");
  } finally { for (const f of frames) f.close(); }
}

/** Plays the finished frames in real time into a recorder. */
async function film(c: HTMLCanvasElement, g: CanvasRenderingContext2D, frames: ImageBitmap[], fps: number, type: string, signal?: AbortSignal): Promise<Blob> {
  g.drawImage(frames[0], 0, 0);
  const stream = c.captureStream(fps), parts: Blob[] = [];
  try {
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12_000_000 });
    rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
    const stopped = new Promise<void>((r) => { rec.onstop = () => r(); rec.onerror = () => r(); });
    rec.start();
    const t0 = performance.now();
    await new Promise<void>((done) => {
      const tick = () => {
        const i = Math.floor(((performance.now() - t0) / 1000) * fps);
        if (i >= frames.length || signal?.aborted || rec.state === "inactive") return done();
        g.drawImage(frames[i], 0, 0); requestAnimationFrame(tick);
      };
      tick();
    });
    if (rec.state !== "inactive") rec.stop();
    await stopped;
  } finally { for (const t of stream.getTracks()) t.stop(); }
  return new Blob(parts, { type: type.split(";")[0] });
}
