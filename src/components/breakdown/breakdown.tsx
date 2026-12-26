"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { collectAssets, createPosterConfig, exportPoster, layoutFor, posterFileName, posterFonts, type PosterAssets, type PosterConfig, type PosterFile, type PosterFonts } from "@/components/poster";
import { Sheet } from "@/components/sheet";
import { stageControls, useStageView } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { download } from "@/components/studio/actions";
import { usePhone } from "@/components/ui/use-phone";
import type { Box, StageApi } from "@/contracts";
import { useGarments, useHydrated, useReducedMotionPref, useStudio, wearable } from "@/state";
import { gather } from "./layers";
import { PosterControls } from "./poster-controls";
import { PosterStage } from "./poster-stage";

/** Renders averaged for the first pictures. */
const DRAFT = 40;
const subscribe = (f: () => void) => { addEventListener("resize", f); return () => removeEventListener("resize", f); };
const useViewport = () => useSyncExternalStore(subscribe, () => `${innerWidth}x${innerHeight}`, () => "0x0").split("x").map(Number);
const liveMannequin = (): Box | null => stageControls()?.screenBounds().mannequin ?? null;

export function Breakdown() {
  const { status } = useGarments();
  if (!useHydrated() || status === "idle" || status === "loading") return <main aria-busy="true"><h1 className="sr-only">Outfit breakdown</h1></main>;
  return <Sequence />;
}

function Sequence() {
  const router = useRouter();
  const phone = usePhone();
  const reduced = useReducedMotionPref();
  const outfit = useStudio((s) => s.outfit);
  const { garments } = useGarments();
  const stage = useStageView((s) => s.controls);
  const [config, setConfig] = useState<PosterConfig>(() => createPosterConfig(outfit, garments.filter(wearable)));
  const [assets, setAssets] = useState<PosterAssets | null>(null);
  const [fonts, setFonts] = useState<PosterFonts | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [stop, setStop] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [reveal, setReveal] = useState(() => (new URLSearchParams(location.search).has("reveal") ? 1 : 0));

  // Quick pictures first, so that the sequence starts soon. The finished ones take their place when everything stands still.
  useEffect(() => {
    if (!stage || !config.items.length) return;
    const abort = new AbortController();
    void (async () => {
      try {
        const names = await posterFonts();
        await stage.ready();
        abort.signal.throwIfAborted();
        stage.setView("front", !reduced);
        const next = await gather(stage, config, assets, { signal: abort.signal, samples: DRAFT, onStep: (done, of) => { if (!abort.signal.aborted) setProgress([done, of]); } });
        if (abort.signal.aborted) return;
        setFonts(names); setAssets(next); setProgress(null);
      } catch (e) {
        if (abort.signal.aborted) return;
        console.warn("Breakdown could not be photographed", e);
        setProgress(null); setFailed(true);
      }
    })();
    return () => abort.abort();
    // Only the style decides which pictures are needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, config.style, attempt]);

  const [playing, setPlaying] = useState(true), fine = useRef<{ of: PosterAssets; done: Promise<PosterAssets> } | null>(null);
  /** The finished pictures. They are taken once for each set of drafts, also when an export asks first. */
  const finish = useCallback((of: PosterAssets, on: StageApi) => {
    if (fine.current?.of === of) return fine.current.done;
    const done = collectAssets(on, { ...config, items: config.items.map((i) => ({ ...i, visible: true })) });
    const entry = { of, done };
    fine.current = entry;
    done.then((next) => { if (fine.current !== entry) return; entry.of = next; setAssets(next); }, (e) => { if (fine.current === entry) fine.current = null; console.warn("The drafts stay", e); });
    return done;
    // Only the style decides which pictures are needed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.style]);
  useEffect(() => () => { fine.current = null; }, []);
  useEffect(() => { if (stage && assets && open && !playing) void finish(assets, stage).catch(() => undefined); }, [stage, assets, open, playing, finish]);

  const layout = useMemo(() => (assets && fonts ? layoutFor(config, assets, fonts) : null), [config, assets, fonts]);

  const [vw, vh] = useViewport();
  const snaps = useMemo(() => [0, 150, Math.max(260, Math.round(vh * 0.5))], [vh]);
  const area = useMemo<Box>(() => (phone
    ? { x: 12, y: 12, width: vw - 24, height: vh - 24 - 48 - 24 - snaps[Math.min(stop, 1)] }
    : { x: 32, y: 80, width: vw - 32 - 392, height: vh - 80 - 32 }), [phone, vw, vh, snaps, stop]);

  const back = useCallback(() => router.push("/studio"), [router]);
  const close = () => { setSelected(null); if (layout) setOpen(false); else back(); };
  const move = (id: string, dx: number, dy: number) => setConfig((c) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, dx: i.dx + dx, dy: i.dy + dy } : i)) }));

  async function save(kind: PosterFile) {
    if (!stage || !assets) return;
    setExporting(true);
    try {
      // 4K is photographed again at twice the size, so it really is sharper.
      const source = config.format === "story4k" ? await collectAssets(stage, config, { detail: 2 }) : await finish(assets, stage);
      download(await exportPoster(config, source, kind), posterFileName(config, kind));
    } catch (e) {
      console.warn("Poster export failed", e);
      toast("The poster could not be saved. Try again, or choose a smaller format.", { tone: "error" });
    } finally { setExporting(false); }
  }

  const message = !config.items.length ? "Put on at least one piece first, then come back for the breakdown."
    : failed ? "The pieces could not be photographed." : null;
  const controls = (
    <PosterControls config={config} onConfig={setConfig} selected={selected} onSelect={setSelected} exporting={exporting || !layout} onExport={(f) => void save(f)} onBack={close} onReveal={() => { setSelected(null); setReveal((v) => v + 1); }} conflicts={layout?.conflicts.length ?? 0} />
  );
  return (
    <main onKeyDown={(e) => { if (e.key === "Escape" && !e.defaultPrevented) close(); }}>
      <h1 className="sr-only">Outfit breakdown</h1>
      {layout && assets && fonts && (
        <PosterStage config={config} layout={layout} assets={assets} fonts={fonts} area={area} live={liveMannequin} open={open} onClosed={back} onPlaying={setPlaying} reveal={reveal} onTurn={(yaw) => stage?.setYaw(yaw, false)}
          reduced={reduced} selected={selected} onSelect={setSelected} onMove={move} />
      )}
      {!layout && (
        <div className="fixed bottom-24 left-gutter z-panel grid justify-items-start gap-1 border border-line bg-raised px-4 pb-1 pt-3">
          <p role={message ? "alert" : "status"} className="text-small text-ink-soft">{message ?? (progress ? `Photographing the pieces, ${progress[0]} of ${progress[1]}` : "Preparing the mannequin")}</p>
          <span className="flex gap-5">
            {failed && <button type="button" className="btn" onClick={() => { setFailed(false); setAttempt((a) => a + 1); }}>Try again</button>}
            <button type="button" className="btn" onClick={back}>Back to studio</button>
          </span>
        </div>
      )}
      {layout && (phone
        ? <Sheet label="Poster" snaps={snaps} index={stop} onSnap={setStop} bottom="calc(48px + var(--safe-bottom))">{controls}</Sheet>
        : <aside aria-label="Poster" className="fixed bottom-8 right-gutter top-20 z-panel w-panel overflow-y-auto overscroll-contain transition-opacity delay-700 duration-300 starting:opacity-0">{controls}</aside>)}
    </main>
  );
}
