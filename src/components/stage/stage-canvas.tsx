"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { useStageView } from "@/components/shell/stage-view";
import { usePrefs, useRotation, useWardrobe } from "@/state";
import { loadBody, type BodyData } from "@/three/body/data";
import { createStageControls } from "@/three/stage-api";
import { StageEngine } from "@/three/stage/engine";
import { modeFrom } from "@/three/quality";
import { useStageMode } from "@/three/stage/use-mode";
import type { StageControls, StageOptions } from "@/three/types";
import type { StageProps } from ".";
import { StageFallback } from "./stage-fallback";
import { useGestures } from "./use-gestures";

const hasWebGL = () => {
  try {
    const g = document.createElement("canvas").getContext("webgl2");
    g?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!g;
  } catch { return false; }
};
/** Size of the copy of the last picture. Small enough for the canvas memory of a phone. */
const STILL_PIXELS = 1.2e6;
const message = (e: unknown) => (e instanceof Error ? e.message : "The studio could not start.");

export default function StageCanvas({ options, onSelect, onReady, onError, className }: StageProps) {
  const box = useRef<HTMLDivElement>(null), still = useRef<HTMLCanvasElement>(null);
  const [supported] = useState(hasWebGL);
  const [data, setData] = useState<BodyData | null>(null);
  const [engine, setEngine] = useState<StageEngine | null>(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({ onSelect, onReady, onError });
  useEffect(() => { cb.current = { onSelect, onReady, onError }; });
  const fail = useCallback((m: string) => cb.current.onError?.(m), []);

  useEffect(() => {
    if (!supported) { useStageView.setState({ still: true }); return; }
    let live = true;
    loadBody().then((d) => { if (live) setData(d); }, (e: unknown) => { if (live) fail(message(e)); });
    return () => { live = false; };
  }, [supported, fail]);

  const tap = useCallback((x: number, y: number) => {
    const hit = engine?.pick(x, y);
    cb.current.onSelect?.(hit?.garment ?? null, hit?.figure ?? "");
  }, [engine]);
  useGestures(box, engine, tap);

  const started = useCallback((e: StageEngine, controls: StageControls) => {
    setEngine(e);
    e.onYaw = (y) => { if (box.current) box.current.dataset.yaw = y.toFixed(3); };
    void controls.ready().then(() => { setReady(true); cb.current.onReady?.(controls); });
  }, []);

  return (
    <div ref={box} data-testid="stage" data-ready={ready} data-yaw="0" className={className} tabIndex={0} role="group"
      aria-label="Mannequin. Arrow keys turn it, plus and minus zoom, zero restores the framing."
      style={{ position: "absolute", inset: 0, touchAction: "none", userSelect: "none", cursor: "grab", outlineOffset: -4 }}>
      {!supported && <StageFallback options={options} />}
      {data && (
        <Canvas frameloop="demand" flat dpr={[1, 2]} gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }}
          style={{ opacity: ready ? 1 : 0, transition: options.reducedMotion ? "none" : "opacity 640ms cubic-bezier(0.22,0.8,0.24,1)" }}>
          <Director data={data} options={options} still={still} onStart={started} fail={fail} />
        </Canvas>
      )}
      {/* The last finished picture, shown while the browser holds the graphics context back. */}
      <canvas ref={still} aria-hidden data-testid="stage-still" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", visibility: "hidden", pointerEvents: "none" }} />
    </div>
  );
}

interface DirectorProps { data: BodyData; options: StageOptions; still: RefObject<HTMLCanvasElement | null>; onStart(e: StageEngine, c: StageControls): void; fail(m: string): void }
/** Hands options and frames from React to the engine, which owns everything in the scene. */
function Director({ data, options, still, onStart, fail }: DirectorProps) {
  const { gl, scene, invalidate } = useThree();
  const engine = useRef<StageEngine | null>(null);
  const latest = useRef(options);
  const extra = useRef<{ top: number; bottom: number } | null>(null);

  const apply = useCallback((o: StageOptions) => {
    latest.current = o;
    engine.current?.set(extra.current ? { ...o, insets: { ...o.insets, ...extra.current } } : o);
  }, []);
  useEffect(() => { apply(options); }, [options, apply]);
  useEffect(() => {
    const e = new StageEngine(gl, scene, data, () => invalidate(), fail), canvas = gl.domElement;
    engine.current = e;
    const cover = (on: boolean) => { if (still.current) still.current.style.visibility = on ? "visible" : "hidden"; };
    const lost = (ev: Event) => { ev.preventDefault(); e.lose(); cover(true); }, back = () => e.restore();
    e.onStill = () => {
      const c = still.current, k = Math.min(1, Math.sqrt(STILL_PIXELS / (canvas.width * canvas.height))), w = Math.round(canvas.width * k), h = Math.round(canvas.height * k);
      if (!c || !w || !h) return;
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      c.getContext("2d")?.drawImage(canvas, 0, 0, w, h);
      cover(false);
    };
    e.quality.setMode(modeFrom(usePrefs.getState().quality));
    const prefs = usePrefs.subscribe((p) => e.quality.setMode(modeFrom(p.quality)));
    canvas.addEventListener("webglcontextlost", lost); canvas.addEventListener("webglcontextrestored", back);
    e.setLine(useRotation.getState().index);
    const follow = useRotation.subscribe((r) => e.setLine(r.index));
    const room = () => {
      const r = useStageView.getState().clothes, b = canvas.getBoundingClientRect();
      e.setBox({ x: b.x, y: b.y, width: b.width, height: b.height });
      e.setRoom(r && { ...r, x: r.x - b.x, y: r.y - b.y }, useStageMode.getState().mode);
    };
    room();
    let was = useStageView.getState().clothes;
    const rooms = useStageView.subscribe((v) => { if (v.clothes !== was) { was = v.clothes; room(); } });
    const switched = useStageMode.subscribe(room);
    const browse = useWardrobe.subscribe(() => { if (was) e.refresh(); });
    apply(latest.current);
    onStart(e, createStageControls(e, canvas, (i) => { extra.current = i; apply(latest.current); }));
    return () => {
      canvas.removeEventListener("webglcontextlost", lost); canvas.removeEventListener("webglcontextrestored", back);
      prefs(); follow(); rooms(); switched(); browse(); engine.current = null; e.dispose();
    };
  }, [gl, scene, data, still, invalidate, fail, onStart, apply]);

  useFrame((s, dt) => {
    if (engine.current?.frame(dt, s.size.width, s.size.height, s.viewport.dpr)) invalidate();
  }, 1);
  return null;
}
