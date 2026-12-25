"use client";
import { useMemo, useState } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { useStageOverrides } from "@/components/shell/stage-view";
import { usePhone } from "@/components/ui/use-phone";
import { MeasureWheel } from "@/components/wheel/measure-wheel";
import { kindOf } from "@/components/wheel/units";
import { Wheel } from "@/components/wheel/wheel";
import type { MeasurementKey } from "@/contracts";
import { BODY_NOTE, MEASUREMENT_LABELS, RANGES, SILHOUETTES } from "@/data/body";
import { FINISHES } from "@/data/studio";
import { useHydrated, usePrefs, useStudio } from "@/state";
import { BodyProfiles } from "./BodyProfiles";
import { HeightRuler } from "./HeightRuler";

const DETAIL: MeasurementKey[] = ["shoulder", "chest", "waist", "hip", "neck", "torso", "arm", "leg", "inseam", "thigh", "calf"];
const PANEL = 330;

export function BodyStudio() {
  return useHydrated() ? <Controls /> : <main aria-busy="true"><h1 className="sr-only">Body studio</h1></main>;
}

function Controls() {
  const phone = usePhone();
  const { body, setMeasure, clearOverride, setSilhouette, setFinish, resetBody, begin, commit } = useStudio();
  const { units, setPrefs } = usePrefs();
  const [more, setMore] = useState(body.overrides.length > 0);
  const m = body.measurements;
  useStageOverrides(useMemo(() => ({ insets: phone ? { top: 56, right: 60, bottom: 48 + PANEL, left: 0 } : { top: 72, right: 440, bottom: 48, left: 0 } }), [phone]));

  const change = (k: MeasurementKey) => (v: number) => { begin(); setMeasure(k, v); };
  const wheel = (k: MeasurementKey, size: "large" | "compact") => (
    <div key={k} className={size === "large" ? "-order-1 md:order-none" : undefined}>
      <MeasureWheel testId={`measure-${k}`} label={MEASUREMENT_LABELS[k]} size={size} measure={kindOf(k)} system={units} value={m[k]} min={RANGES[k].min} max={RANGES[k].max} onChange={change(k)} onCommit={commit} />
      {size === "compact" && body.overrides.includes(k) && <button type="button" className="btn text-muted" onClick={() => clearOverride(k)}>Estimate instead</button>}
    </div>
  );
  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto">
      <div className="fixed inset-x-0 top-0 z-chrome px-4 md:hidden"><MobileTop title="Body" /></div>
      <HeightRuler height={m.height} units={units} onChange={(v) => setMeasure("height", v)} onDragStart={begin} onDragEnd={commit} />
      <section data-testid="edit-panel" aria-label="Body" style={phone ? { height: PANEL } : undefined}
        className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-panel grid content-start gap-7 overflow-y-auto overscroll-contain bg-surface px-4 pb-8 pt-5 md:inset-x-auto md:bottom-0 md:right-0 md:top-bar md:w-[400px] md:bg-paper md:px-10 md:pt-6 md:rule-l">
        <div className="flex items-start justify-between gap-4">
          <h1 className="hidden font-display text-title md:block">Body</h1>
          <div role="group" aria-label="Units" className="flex gap-5">
            <button type="button" className="btn text-muted aria-pressed:text-ink" aria-pressed={units === "metric"} onClick={() => setPrefs({ units: "metric" })}>cm, kg</button>
            <button type="button" className="btn text-muted aria-pressed:text-ink" aria-pressed={units === "imperial"} onClick={() => setPrefs({ units: "imperial" })}>ft, lb</button>
          </div>
        </div>
        {wheel("height", "large")}
        {wheel("weight", "large")}
        <p className="text-small text-ink-soft">{BODY_NOTE}</p>

        <div role="group" aria-label="Starting shape" className="flex flex-wrap gap-x-5">
          {SILHOUETTES.map((s) => <button key={s.id} type="button" aria-pressed={body.silhouette === s.id} onClick={() => setSilhouette(s.id)} className="btn text-muted aria-pressed:text-ink">{s.name}</button>)}
        </div>
        <label className="grid grid-cols-3 text-small text-ink-soft">
          <span className="sr-only">Proportion</span>
          <input type="range" min={0} max={1} step={0.01} value={m.proportion} onPointerDown={begin} onPointerUp={commit} onPointerCancel={commit} onChange={(e) => setMeasure("proportion", Number(e.target.value))}
            aria-valuetext={m.proportion < 0.34 ? "Masculine" : m.proportion > 0.66 ? "Feminine" : "Neutral"} className="col-span-3 h-11 w-full accent-[var(--ink)]" />
          <span aria-hidden>Masculine</span><span aria-hidden className="text-center">Neutral</span><span aria-hidden className="text-right">Feminine</span>
        </label>

        <div>
          <button type="button" className="btn" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Fewer measurements" : "More measurements"}</button>
          {more && (
            <div className="grid gap-5 pt-3">
              {DETAIL.map((k) => wheel(k, "compact"))}
              <div><Wheel testId="measure-shoe" label={MEASUREMENT_LABELS.shoe} size="compact" unit="EU" value={m.shoe} min={RANGES.shoe.min} max={RANGES.shoe.max} step={RANGES.shoe.step} majorEvery={2} mediumEvery={1} onChange={change("shoe")} onCommit={commit} /></div>
            </div>
          )}
        </div>

        <div role="group" aria-label="Mannequin finish" className="flex flex-wrap gap-x-5">
          {FINISHES.map((f) => <button key={f.id} type="button" aria-pressed={body.finish === f.id} onClick={() => setFinish(f.id)} className="btn text-muted aria-pressed:text-ink">{f.name}</button>)}
        </div>
        <BodyProfiles />
        <button type="button" className="btn justify-self-start" onClick={resetBody}>Reset to default</button>
      </section>
    </main>
  );
}
