"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { claudeAnalyzer, claudeAvailable } from "@/ai/providers/remote";
import { ProviderError, type Availability } from "@/ai/providers/types";
import type { TikTokInfo } from "@/ai/tiktok/url";
import { localAnalyzer } from "@/ai/vision/local";
import { DETECTOR, DETECTOR_BYTES } from "@/ai/vision/model";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { cleanImage } from "@/components/ui/image";
import type { DetectedGarment, OutfitItem, RemixMode } from "@/contracts";
import { nowIso } from "@/lib/id";
import { takeShared } from "@/lib/share";
import { findAddress } from "@/server/shop/links";
import { useHydrated, usePrefs, useStudio } from "@/state";
import { ConfirmStep } from "./ConfirmStep";
import type { PinAnswer } from "@/server/shop/types";
import { PhotoView } from "./PhotoView";
import { ResultStep } from "./ResultStep";
import { SourceStep } from "./SourceStep";

type Step = "source" | "photo" | "confirm" | "result";
type Engine = "device" | "claude";
const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;
const NAMES: Record<RemixMode, string> = { recreate: "Imported fit", remix: "Remixed fit", closet: "Fit from my closet" };

export function ImportFit() {
  const ready = useHydrated(), router = useRouter();
  const [step, setStep] = useState<Step>("source");
  const [tiktok, setTikTok] = useState<TikTokInfo | null>(null), [pin, setPin] = useState<PinAnswer | null>(null);
  const credit = tiktok ?? pin;
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [garments, setGarments] = useState<DetectedGarment[]>([]);
  const [chosen, setChosen] = useState<DetectedGarment[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const bring = useCallback(async (f: File) => {
    setError(null);
    try { const { blob } = await cleanImage(f); setPhoto({ blob, url: URL.createObjectURL(blob) }); setGarments([]); setSelected(null); setStep("photo"); }
    catch (e) { setError(e instanceof Error ? e.message : "That picture could not be read."); }
  }, []);
  const [shared, setShared] = useState<string>();
  useEffect(() => void takeShared()?.then(({ text, files, missed }) => {
    if (missed) setError("The share did not arrive. Paste the link or add the picture here.");
    setShared(findAddress(text)?.href);
    if (files[0]) void bring(files[0]);
  }), [bring]);
  function found(list: DetectedGarment[], text: string | null) { setGarments(list); setNote(text); setSelected(null); setStep("confirm"); }
  function apply(items: OutfitItem[], mode: RemixMode) {
    const studio = useStudio.getState(), locked = studio.outfit.items.filter((i) => i.locked).length;
    studio.applyItems(items, { name: NAMES[mode], source: { kind: "import", ...(credit ? { url: credit.url, ...(credit.creator ? { creator: credit.creator } : {}) } : {}) } });
    toast(locked ? "On the mannequin. Locked pieces stayed." : "On the mannequin", { action: { label: "Undo", run: () => useStudio.getState().undo() } });
    router.push("/studio");
  }
  const restart = () => { setStep("source"); setPhoto(null); setGarments([]); setTikTok(null); setPin(null); setNote(null); setError(null); };

  return (
    <main className="min-h-dvh px-gutter pb-32 pt-[calc(24px+var(--safe-top))] md:pt-28">
      <header className="flex items-end justify-between gap-6 pb-8">
        <h1 className="font-display text-title">Import fit</h1>
        {step !== "source" && <button type="button" className="btn" onClick={restart}>Start over</button>}
      </header>
      {!ready ? <p role="status" className="text-small text-muted">Opening</p> : step === "source" ? (
        <SourceStep key={shared} shared={shared} tiktok={tiktok} onTikTok={(i) => { setTikTok(i); setPin(null); }} pin={pin} onPin={(p) => { setPin(p); setTikTok(null); }} onPhoto={bring} error={error} onError={setError} onWords={(d) => { setPhoto(null); found(d, null); }} />
      ) : (
        <div className={photo ? "grid gap-8 md:grid-cols-[minmax(0,1fr)_380px] md:gap-16" : "max-w-xl"}>
          {photo && <div className="md:sticky md:top-28 md:justify-self-center md:self-start"><PhotoView url={photo.url} garment={garments.find((g) => g.id === selected)} />{credit?.creator && <p className="pt-3 text-small text-muted">From {credit.creator} on {tiktok ? "TikTok" : "Pinterest"}</p>}</div>}
          {step === "photo" && photo && <AnalyzeStep photo={photo.blob} onFound={found} />}
          {step === "confirm" && <ConfirmStep garments={garments} onChange={setGarments} note={note} selected={selected} onSelect={setSelected} fromPhoto={!!photo} onConfirm={(g) => { setChosen(g); setSelected(null); setStep("result"); }} />}
          {step === "result" && <ResultStep detected={chosen} onApply={apply} onBack={() => setStep("confirm")} />}
        </div>
      )}
    </main>
  );
}

function AnalyzeStep({ photo, onFound }: { photo: Blob; onFound(g: DetectedGarment[], note: string | null): void }) {
  const { photoConsentAt, setPrefs } = usePrefs();
  const [claude, setClaude] = useState<Availability | null>(null);
  const [engine, setEngine] = useState<Engine>("device");
  const [state, setState] = useState<{ text: string; loaded?: number; total?: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);
  useEffect(() => { void claudeAvailable().then(setClaude); return () => run.current?.abort(); }, []);

  async function analyze() {
    const stop = new AbortController();
    run.current = stop; setError(null); setState({ text: "Preparing the photo" });
    try {
      const list = await (engine === "claude" ? claudeAnalyzer : localAnalyzer).analyze(photo, {
        signal: stop.signal,
        onDownload: (loaded, total) => setState({ text: "Downloading the detector", loaded, total }),
        onStage: (s) => setState({ text: { loading: "Opening the detector", analyzing: "Looking for clothes", measuring: "Measuring colours" }[s] }),
      });
      onFound(list, list.length ? null : "No clothes were recognised in this photo. Add the pieces you see.");
    } catch (e) {
      if (!stop.signal.aborted) setError(e instanceof ProviderError ? e.message : "The photo could not be read. Add the pieces by hand instead.");
    }
    if (run.current === stop) { run.current = null; setState(null); }
  }
  const share = state?.total && state.loaded !== undefined ? state.loaded / state.total : null, needsConsent = engine === "claude" && !photoConsentAt;
  return (
    <section aria-label="Find the clothes" className="grid content-start gap-5">
      {claude?.available && !state && <Choice<Engine> label="Read the photo" options={[{ id: "device", name: "On this device" }, { id: "claude", name: "With Claude" }]} value={engine} onChange={setEngine} />}
      {engine === "device" ? <p className="text-small text-ink-soft">The photo stays on this device. The first time, your browser downloads about {mb(DETECTOR_BYTES)}: the detector from {DETECTOR.host} and what runs it. After that it is kept.</p> : (
        <div className="grid gap-2 text-small text-ink-soft">
          <p>The photo goes through this site to Anthropic, which reads it with Claude and may keep it for up to 30 days. FORME does not store it. Claude also suggests fabric and fit.</p>
          <label className="flex min-h-hit items-center gap-3"><input type="checkbox" className="size-5 accent-[var(--ink)]" checked={!!photoConsentAt} onChange={(e) => setPrefs({ photoConsentAt: e.target.checked ? nowIso() : null })} />Send my photos there when I ask for it</label>
        </div>
      )}
      {state ? (
        <div role="status" className="grid gap-3">
          <p>{state.text}{state.loaded !== undefined && <span className="measure text-muted"> {(state.loaded / 1e6).toFixed(1)}{state.total ? ` of ${(state.total / 1e6).toFixed(1)}` : ""} MB</span>}</p>
          {share !== null && <div className="h-px bg-line"><div className="h-px bg-ink" style={{ width: `${share * 100}%` }} /></div>}
          <button type="button" className="btn justify-self-start" onClick={() => run.current?.abort()}>Cancel</button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-6">
          <button type="button" data-testid="import-submit" className="btn btn-solid" disabled={needsConsent} onClick={() => void analyze()}>{error ? "Try again" : "Find the clothes"}</button>
          <button type="button" className="btn" onClick={() => onFound([], "Add the pieces you see in the photo.")}>Add them by hand</button>
        </div>
      )}
      {error && <p role="alert" className="text-small text-danger">{error}</p>}
    </section>
  );
}
