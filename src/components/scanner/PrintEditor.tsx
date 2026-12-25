"use client";
import { useEffect, useState } from "react";
import type { Box4 } from "@/ai/vision/detect";
import type { View } from "@/ai/vision/desk";
import type { Found } from "@/ai/fit/marks";
import type { PhotoTemplate } from "@/ai/fit/template";
import type { Body, Placement } from "@/ai/vision/print";
import type { VisionSession } from "@/ai/vision/session";
import { CropBox } from "@/components/shop/CropBox";
import { Choice } from "@/components/ui/Choice";
import { useUrl } from "./use-url";

export interface PrintDraft extends Placement { blob: Blob; side: "front" | "back" }
type Mode = "none" | "print" | "pattern";
const MODES = [{ id: "none", name: "No print" }, { id: "print", name: "Print" }, { id: "pattern", name: "Pattern all over" }] as const;
export interface CutView { id: string; view: View; width: number; height: number; body: Body; photo: Blob; cutout: Blob; mask: Blob }
interface Props { cut: CutView; vision: VisionSession; found: Box4 | null; color: string; side?: "front" | "back"; start: Mode; /** the garment's landmarks, when its 3D shape takes a photo */ on: { template: PhotoTemplate; marks: Found } | null; onChange(p: PrintDraft | null, frame: Box4 | null): void }

/** Lifts the print off the photo and places it on a plain garment. Position, size and angle stay the person's to change. */
export function PrintEditor({ cut, vision, found, color, side = "front", start, on, onChange }: Props) {
  const { width: w, height: h, body } = cut;
  const middle: Box4 = [(body.left + body.width * 0.25) / w, (body.top + body.height * 0.25) / h, (body.width * 0.5) / w, (body.height * 0.3) / h];
  const [mode, setMode] = useState<Mode>(start), [box, setBox] = useState<Box4>(found ?? middle), [framing, setFraming] = useState(false), [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<PrintDraft | null>(null);
  const printUrl = useUrl(draft?.blob);
  const give = (d: PrintDraft | null) => { setDraft(d); onChange(d, d && !d.repeat ? box : null); };

  useEffect(() => {
    const stop = new AbortController(), o = { signal: stop.signal };
    // A short wait, so that dragging the frame does not lift the print at every step.
    const timer = setTimeout(async () => {
      if (mode === "none") { give(null); return; }
      try {
        const made = mode === "print" ? await vision.call("print", [cut.id, cut.view, box, on && { ...on, side }], o) : await vision.call("pattern", [cut.id, cut.view], o);
        if (stop.signal.aborted) return;
        setFailed(false);
        give("at" in made ? { blob: made.image, side, ...made.at } : { blob: made.image, side, x: 0.5, y: 0.5, scale: Math.min(2, made.scale), rotate: 0, repeat: true });
      } catch { if (!stop.signal.aborted) setFailed(true); }
    }, 180);
    return () => { stop.abort(); clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- give follows from the rest
  }, [mode, box, cut, side, on, vision]);

  const turn = (p: Partial<Placement>) => { if (draft) give({ ...draft, ...p }); };
  const slider = (label: string, key: "x" | "y" | "scale" | "rotate", min: number, max: number, step: number, say: (v: number) => string) => draft && (
    <label className="grid text-small text-ink-soft"><span className="flex justify-between"><span>{label}</span><span className="measure">{say(draft[key])}</span></span>
      <input type="range" min={min} max={max} step={step} value={draft[key]} aria-valuetext={say(draft[key])} className="h-11 w-full accent-[var(--ink)]" onChange={(e) => turn({ [key]: Number(e.target.value) })} /></label>
  );
  const percent = (v: number) => `${Math.round(v * 100)}%`, share = Math.min(280 / h, 220 / w);
  const at = (d: PrintDraft) => ({ width: d.scale * body.width * share, left: (body.left + d.x * body.width) * share, top: (body.top + d.y * body.height) * share, transform: `translate(-50%, -50%) rotate(${d.rotate}deg)` });
  return (
    <section aria-label="Print" className="grid gap-4" data-testid="scan-print">
      <Choice<Mode> label="Print or pattern" options={MODES} value={mode} onChange={setMode} />
      {failed && <p role="alert" className="text-small text-danger">The print could not be lifted from this photo.</p>}
      {mode !== "none" && (
        <div className="grid gap-5 sm:grid-cols-[auto_minmax(0,1fr)]">
          {/* The garment's outline in its plain color, with the lifted print where it will sit. */}
          <div className="relative overflow-hidden" style={{ width: w * share, height: h * share }}>
            <Outline mask={cut.mask} color={color} width={w * share} height={h * share}>
              {draft && printUrl && (draft.repeat ? <span className="absolute inset-0" style={{ backgroundImage: `url(${printUrl})`, backgroundSize: `${draft.scale * body.width * share}px auto`, backgroundPosition: `${(body.left + draft.x * body.width) * share}px ${(body.top + draft.y * body.height) * share}px` }} />
                // eslint-disable-next-line @next/next/no-img-element -- blob URL
                : <img src={printUrl} alt="The print from your photo" data-testid="scan-print-image" className="absolute max-w-none" style={at(draft)} />)}
            </Outline>
          </div>
          {draft && (
            <div className="grid content-start gap-2">
              {slider("Across", "x", 0, 1, 0.01, percent)}{slider("Down", "y", 0, 1, 0.01, percent)}{slider("Size", "scale", 0.03, 1.4, 0.01, percent)}{slider("Turn", "rotate", -180, 180, 1, (v) => `${Math.round(v)}°`)}
              {mode === "print" && <button type="button" className="btn justify-self-start" aria-expanded={framing} onClick={() => setFraming((f) => !f)}>{framing ? "Close the frame" : "Choose what belongs to the print"}</button>}
            </div>
          )}
        </div>
      )}
      {mode === "print" && framing && <CropFrame cut={cut} box={box} found={found} onChange={setBox} />}
      {mode !== "none" && <p className="text-small text-muted">Lifted from your photo. On the mannequin it sits on a similar 3D shape, so folds and edges will differ.</p>}
    </section>
  );
}

/** The untrimmed photo, because the frame counts in shares of it. */
function CropFrame({ cut, box, found, onChange }: { cut: CutView; box: Box4; found: Box4 | null; onChange(b: Box4): void }) {
  const url = useUrl(cut.photo);
  return url ? <CropBox url={url} box={box} label="print" suggestions={found ? [found] : []} className="max-h-[44dvh]" onChange={([x, y, w, h]) => onChange([x, y, w, h])} /> : null;
}
/** Clips its children to the garment's outline. */
function Outline({ mask, color, width, height, children }: { mask: Blob; color: string; width: number; height: number; children: React.ReactNode }) {
  const url = useUrl(mask);
  return url ? <div className="absolute inset-0" style={{ background: color, width, height, maskImage: `url(${url})`, maskSize: "100% 100%" }}>{children}</div> : null;
}
