"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BodyMeasurements, OutfitItem } from "@/contracts";
import { Stage } from "@/components/stage";
import { Page } from "@/components/ui/Page";
import { DEFAULT_MEASUREMENTS } from "@/data/body";
import { nowIso } from "@/lib/id";
import { useGarments } from "@/state";
import { DEFAULT_CAMERA, DEFAULT_LIGHTING, type StageControls, type StageOptions } from "@/three/types";
import { CHECKS, firstOutfit, gapsDuring, measured, wait, type CheckId, type CheckResult } from "./checks";
import { smoothness, verdict } from "./frames";
import { installMeter } from "./meter";

interface Device { screen: string; pixelRatio: number; graphics: string; browser: string; /** ms between two pictures at rest. */ screenMs: number; firstFigureMs: number }
interface Report { version: 1; startedAt: string; device: Device; /** Still running, so if the page dies we know where. */ now: CheckId | null; results: CheckResult[] }
const KEY = "forme-device-check", WORDS = { smooth: "Smooth", usable: "Usable, not smooth", slow: "Slow" };
const keep = (r: Report) => { try { localStorage.setItem(KEY, JSON.stringify(r)); } catch { /* private mode: only the reminder after a crash is lost */ } };
/** The report of a run that never finished: the browser closed or reloaded the page. */
function unfinished(): Report | null {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Report | null; return r?.version === 1 && r.now ? r : null; } catch { return null; }
}
const nameOf = (id: CheckId) => CHECKS.find((c) => c.id === id)?.name ?? id;

export function DeviceCheck() { return <Page title="Device check" back="/settings"><Check /></Page>; }

function Check() {
  const { garments, status, error } = useGarments();
  const box = useRef<HTMLDivElement>(null), halt = useRef<AbortController | null>(null), opened = useRef(0);
  const [controls, setControls] = useState<StageControls | null>(null), [first, setFirst] = useState(0), [problem, setProblem] = useState<string | null>(null);
  const [items, setItems] = useState<OutfitItem[] | null>(null), [body, setBody] = useState<BodyMeasurements>(DEFAULT_MEASUREMENTS);
  const [report, setReport] = useState<Report | null>(null), [running, setRunning] = useState<CheckId | null>(null), [left] = useState(unfinished), [away, setAway] = useState(false);
  // Before the stage below makes its canvas.
  const [metered] = useState(() => { installMeter(); return true; });
  useEffect(() => { opened.current = performance.now(); return () => halt.current?.abort(); }, []);
  const outfit = useMemo(() => items ?? (garments.length ? firstOutfit() : null), [items, garments]);
  const options = useMemo<StageOptions | null>(() => outfit && {
    figures: [{ id: "main", items: outfit, measurements: body, finish: "porcelain", pose: "relaxed" }], appearance: "porcelain", scene: null, lighting: DEFAULT_LIGHTING,
    camera: DEFAULT_CAMERA, insets: { top: 0, right: 0, bottom: 0, left: 0 }, layout: "single", split: 0.5, reducedMotion: false,
  }, [outfit, body]);
  const ready = useCallback((c: StageControls) => { setControls(c); setFirst(performance.now() - opened.current); }, []);

  async function start() {
    const canvas = box.current?.querySelector("canvas"), el = box.current;
    if (!controls || !canvas || !el) return;
    const stop = (halt.current = new AbortController()), hidden = () => { if (document.hidden) { setAway(true); stop.abort(); } };
    document.addEventListener("visibilitychange", hidden);
    setAway(false); setProblem(null); el.scrollIntoView({ block: "center" });
    try {
      await wait(1500, stop.signal);
      const rest = smoothness(await gapsDuring(() => wait(1500, stop.signal))), gl = canvas.getContext("webgl2"), info = gl?.getExtension("WEBGL_debug_renderer_info");
      let r: Report = { version: 1, startedAt: nowIso(), now: null, results: [], device: {
        screen: `${screen.width} by ${screen.height}`, pixelRatio: devicePixelRatio, graphics: String((info && gl?.getParameter(info.UNMASKED_RENDERER_WEBGL)) ?? "not told"), browser: navigator.userAgent, screenMs: rest.medianMs, firstFigureMs: Math.round(first),
      } };
      const set = (next: Report) => { r = next; keep(r); setReport(r); };
      for (const c of CHECKS) {
        setRunning(c.id); set({ ...r, now: c.id });
        const result = await measured(c, { controls, canvas, box: () => el.getBoundingClientRect(), signal: stop.signal, wear: setItems, shape: setBody });
        set({ ...r, now: null, results: [...r.results, result] });
        setItems(null); setBody(DEFAULT_MEASUREMENTS); await wait(800, stop.signal);
      }
    } catch (e) {
      if (!stop.signal.aborted) setProblem(e instanceof Error ? e.message : "The check stopped with an error.");
      setReport((r) => { const done = r && { ...r, now: null }; if (done) keep(done); return done; });
    } finally { document.removeEventListener("visibilitychange", hidden); setRunning(null); setItems(null); setBody(DEFAULT_MEASUREMENTS); }
  }
  function save(r: Report) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: "application/json" })), a = document.createElement("a");
    a.href = url; a.download = `forme-device-check-${r.startedAt.slice(0, 16).replace(/[:T]/g, "-")}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  return (
    <div className="grid gap-10 md:grid-cols-2">
      <div ref={box} className="relative h-[62svh] border-y border-line">
        {metered && options && <Stage options={options} onReady={ready} onError={setProblem} />}
      </div>
      <div className="grid max-w-xl content-start gap-6">
        <p className="text-ink-soft">Measures how smoothly FORME runs on this device. It takes about two and a half minutes. Leave the page open, and touch the screen now and then so that it does not go dark. Nothing is sent anywhere.</p>
        {left && !report && <p role="status">Last time the browser closed this page during “{nameOf(left.now!)}”. That usually means there was too little memory. {left.results.length} checks were finished before.</p>}
        {(problem || status === "error") && <p role="alert">{problem ?? error}</p>}
        {away && <p role="status">The check stopped because the page was no longer in front.</p>}
        <div className="flex flex-wrap gap-6">
          {running ? <button type="button" className="btn" onClick={() => halt.current?.abort()}>Stop</button>
            : <button type="button" className="btn btn-solid" data-testid="device-check-start" disabled={!controls} onClick={() => void start()}>{!controls ? "Loading the mannequin" : report ? "Measure again" : "Start"}</button>}
          {report && !running && <button type="button" className="btn" data-testid="device-check-save" onClick={() => save(report)}>Save the numbers</button>}
        </div>
        <ol className="grid" data-testid="device-check-results" data-done={!!report && !running}>
          {CHECKS.map((c) => {
            const r = report?.results.find((x) => x.id === c.id);
            return (
              <li key={c.id} className="grid gap-1 border-t border-line py-4" data-check={c.id}>
                <span className="flex justify-between gap-6"><span className="text-lead">{c.name}</span><span>{running === c.id ? "Measuring" : r?.failed ? "Did not work" : r?.motion ? WORDS[verdict(r.motion, report!.device.screenMs)] : r ? "Works" : ""}</span></span>
                {!r && <span className="text-small text-muted">{c.about}</span>}
                {r?.failed && <span className="text-small">{r.failed}</span>}
                {r?.motion && <span className="text-small text-muted">95% of frames within {r.motion.p95Ms} ms, slowest {r.motion.worstMs} ms</span>}
                {r?.notes.map((n) => <span key={n} className="text-small text-muted">{n}</span>)}
                {r?.graphics && <span className="text-small text-muted">Graphics memory: {Math.round(r.graphics.bufferMB + r.graphics.textureMB)} MB, highest {Math.round(r.graphics.peakMB)} MB</span>}
              </li>
            );
          })}
        </ol>
        {report && <p className="text-small text-muted">{report.device.graphics}. Screen {report.device.screen}, {report.device.pixelRatio} pixels per point, one picture every {report.device.screenMs} ms at rest{report.device.screenMs > 25 ? ". The device holds the screen at 30 pictures a second, perhaps to save battery" : ""}. First mannequin after {(report.device.firstFigureMs / 1000).toFixed(1)} seconds.</p>}
      </div>
    </div>
  );
}
