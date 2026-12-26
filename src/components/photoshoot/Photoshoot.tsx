"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { stageControls, useStageOverrides, useStageView, type StageOverrides } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { download, fileName } from "@/components/studio/actions";
import { usePhone } from "@/components/ui/use-phone";
import type { CameraSettings } from "@/contracts";
import { DEFAULT_CAMERA, POSES, SCENES } from "@/data/studio";
import { useHydrated, useStudio } from "@/state";

const TABS = [{ id: "set", name: "Set" }, { id: "pose", name: "Pose" }, { id: "camera", name: "Camera" }, { id: "light", name: "Light" }, { id: "export", name: "Export" }] as const;
type Tab = (typeof TABS)[number]["id"];
const SHOTS: { id: string; name: string; camera: Partial<CameraSettings>; yaw?: number; pair?: boolean }[] = [
  { id: "full", name: "Full body", camera: { framing: "full", orthographic: false } }, { id: "waist", name: "Waist up", camera: { framing: "waist", orthographic: false } },
  { id: "close", name: "Close-up", camera: { framing: "close", orthographic: false } }, { id: "low", name: "Low angle", camera: { framing: "low", orthographic: false, focal: 50 } },
  { id: "catalog", name: "Catalog", camera: { framing: "full", orthographic: true }, yaw: 0 }, { id: "pair", name: "Front and back", camera: { framing: "full", orthographic: false }, yaw: 0, pair: true },
  { id: "angle", name: "Three-quarter", camera: { framing: "full", orthographic: false }, yaw: -Math.PI / 5 },
];
const SIZES = [{ id: "feed", name: "4 : 5", w: 1080, h: 1350 }, { id: "story", name: "9 : 16", w: 1080, h: 1920 }, { id: "square", name: "Square", w: 1080, h: 1080 }, { id: "large", name: "4K", w: 2160, h: 3840 }] as const;

export function Photoshoot() { return useHydrated() ? <Session /> : <main aria-busy="true"><h1 className="sr-only">Photoshoot</h1></main>; }

function Session() {
  const phone = usePhone(), stage = useStageView((s) => s.controls);
  const s = useStudio();
  const [tab, setTab] = useState<Tab>("set");
  const [pair, setPair] = useState(false);
  const [shot, setShot] = useState("full");
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("feed");
  const [plain, setPlain] = useState(false);
  const [busy, setBusy] = useState<"picture" | "film" | null>(null);
  const [done, setDone] = useState(0);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);
  useStageOverrides(useMemo<StageOverrides>(() => ({
    insets: phone ? { top: 56, right: 0, bottom: 48 + 150, left: 0 } : { top: 64, right: 0, bottom: 132, left: 0 },
    ...(pair ? { layout: "side" as const, figures: [0, Math.PI].map((yaw, i) => ({ id: i ? "b" : "main", items: s.outfit.items, pose: s.outfit.pose, measurements: s.body.measurements, model: s.body.model, finish: s.body.finish, yaw })) } : {}),
  }), [phone, pair, s.outfit, s.body]));

  const { w, h } = SIZES.find((x) => x.id === size) ?? SIZES[0], name = `forme-${fileName(s.outfit.name)}`;
  async function picture() {
    setBusy("picture");
    try { const c = stageControls(); if (!c) throw new Error("no stage"); await c.ready(); download(await c.capture({ width: w, height: h, transparent: plain }), `${name}.png`); }
    catch { toast("The picture could not be made. Try a smaller size.", { tone: "error" }); } finally { setBusy(null); }
  }
  async function film() {
    const abort = new AbortController();
    stop.current = abort; setDone(0); setBusy("film");
    try { const c = stageControls(); if (!c) throw new Error("no stage"); const clip = await c.recordTurntable({ width: 1080, height: 1350, seconds: 6, onProgress: setDone, signal: abort.signal }); download(clip, `${name}-turn.${clip.type.includes("mp4") ? "mp4" : "webm"}`); }
    catch { if (!abort.signal.aborted) toast("This browser could not record the film.", { tone: "error" }); } finally { setBusy(null); }
  }
  const word = (key: string, label: string, on: boolean, act: () => void) => <button key={key} type="button" aria-pressed={on} onClick={act} className="btn text-muted aria-pressed:text-ink">{label}</button>;
  const range = (label: string, value: number, min: number, max: number, step: number, act: (n: number) => void) => (
    <label key={label} className="flex shrink-0 items-center gap-3 text-small text-ink-soft">{label}<input type="range" min={min} max={max} step={step} value={value} className="h-11 w-32 accent-[var(--ink)]" onPointerDown={s.begin} onPointerUp={s.commit} onPointerCancel={s.commit} onChange={(e) => act(Number(e.target.value))} /></label>
  );
  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto">
      <div className="fixed inset-x-0 top-0 z-chrome px-4 md:hidden"><MobileTop title="Photoshoot" back="/studio" /></div>
      <h1 className="sr-only">Photoshoot</h1>
      <section aria-label="Session" className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-chrome bg-paper pb-2 md:bottom-0 md:bg-transparent md:pb-4">
        <div role="group" aria-label={TABS.find((t) => t.id === tab)?.name} className="flex gap-6 overflow-x-auto whitespace-nowrap px-gutter [scrollbar-width:none] md:[justify-content:safe_center]">
          {tab === "set" && [word("own", "As in the look", s.scene === null, () => s.setScene(null)), ...SCENES.map((x) => word(x.id, x.name, s.scene === x.id, () => s.setScene(x.id)))]}
          {tab === "pose" && POSES.map((p) => word(p.id, p.name, s.outfit.pose === p.id, () => s.setPose(p.id)))}
          {tab === "camera" && [...SHOTS.map((x) => word(x.id, x.name, shot === x.id, () => { setShot(x.id); setPair(!!x.pair); s.setCamera({ focal: DEFAULT_CAMERA.focal, ...x.camera }); if (x.yaw !== undefined) stage?.setYaw(x.yaw, true); })), range(`${Math.round(s.camera.focal)} mm`, s.camera.focal, 24, 135, 1, (focal) => s.setCamera({ focal }))]}
          {tab === "light" && [range("Direction", s.lighting.azimuth, -180, 180, 1, (azimuth) => s.setLighting({ azimuth })), range("Height", s.lighting.elevation, 0, 90, 1, (elevation) => s.setLighting({ elevation })), range("Brightness", s.lighting.intensity, 0.2, 2, 0.01, (intensity) => s.setLighting({ intensity })), range("Shadow softness", s.lighting.softness, 0, 1, 0.01, (softness) => s.setLighting({ softness }))]}
          {tab === "export" && <>{SIZES.map((x) => word(x.id, x.name, size === x.id, () => setSize(x.id)))}{word("plain", "No background", plain, () => setPlain(!plain))}
            {stage?.canRecord() && (busy === "film" ? <button type="button" className="btn" onClick={() => stop.current?.abort()}>Stop film, {Math.round(done * 100)}%</button> : <button type="button" className="btn" disabled={!!busy} onClick={() => void film()}>Turntable film, 6 s</button>)}</>}
        </div>
        <div className="flex items-center justify-between gap-6 px-gutter pt-2">
          <div role="group" aria-label="Adjust" className="flex gap-5 md:mx-auto md:gap-8">{TABS.map((t) => word(t.id, t.name, tab === t.id, () => setTab(t.id)))}</div>
          <button type="button" className="btn btn-solid max-md:!min-w-0 md:absolute md:bottom-4 md:right-gutter" disabled={!!busy || !stage} onClick={() => void picture()}>{busy === "picture" ? "Developing" : phone ? "Shoot" : "Take picture"}</button>
        </div>
      </section>
    </main>
  );
}
