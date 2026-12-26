"use client";
import { MeasureWheel } from "@/components/wheel/measure-wheel";
import { scaleFor, type MeasureKind, type UnitSystem } from "@/components/wheel/units";
import { Wheel } from "@/components/wheel/wheel";
import type { BodyKey } from "@/contracts";
import { MEASURE_ENDS, MEASUREMENT_LABELS } from "@/data/body";
import { bodyValue, isSet, modelOf, rangeOf } from "@/lib/body";
import { usePrefs, useStudio } from "@/state";

const kind = (k: BodyKey): MeasureKind => (k === "height" || k === "weight" ? k : "length");
/** "74 cm", "29.25 in". */
export function sayMeasure(k: BodyKey, v: number, units: UnitSystem): string {
  if (k === "shoe") return `EU ${v}`;
  if (MEASURE_ENDS[k]) return "";
  const s = scaleFor(units, kind(k));
  return `${s.format(s.toDisplay(v))} ${s.unit}`.trim();
}

/** One measure: a wheel, or a slider between two words where there is no unit. */
export function Measure({ measure: k, large = false, onActive }: { measure: BodyKey; large?: boolean; onActive(k: BodyKey): void }) {
  const { body, setMeasure, clearOverride, begin, commit } = useStudio(), units = usePrefs((s) => s.units);
  const value = bodyValue(body, k), { min, max, step } = rangeOf(k, modelOf(body)), ends = MEASURE_ENDS[k], label = MEASUREMENT_LABELS[k], own = isSet(body, k);
  const change = (v: number) => { begin(); onActive(k); setMeasure(k, v); }, size = large ? "large" as const : "compact" as const;
  return (
    <div onFocusCapture={() => onActive(k)} onPointerDownCapture={() => onActive(k)}>
      {ends ? (
        <label className="grid grid-cols-2 text-small">
          <span className="col-span-2">{label}</span>
          <input type="range" data-testid={`measure-${k}`} min={min} max={max} step={step} value={value} onPointerUp={commit} onPointerCancel={commit} onKeyUp={commit} onBlur={commit} onChange={(e) => change(Number(e.target.value))}
            className="col-span-2 h-11 w-full accent-[var(--ink)]" />
          <span aria-hidden className="text-ink-soft">{ends[0]}</span><span aria-hidden className="text-right text-ink-soft">{ends[1]}</span>
        </label>
      ) : k === "shoe" ? <Wheel testId="measure-shoe" label={label} size={size} unit="EU" value={value} min={min} max={max} step={step} majorEvery={2} mediumEvery={1} onChange={change} onCommit={commit} />
        : <MeasureWheel testId={`measure-${k}`} label={label} size={size} measure={kind(k)} system={units} value={value} min={min} max={max} onChange={change} onCommit={commit} />}
      {k !== "height" && k !== "weight" && (own ? <button type="button" className="btn text-muted" onClick={() => clearOverride(k)}>Use the estimate</button> : <p className="pt-1 text-small text-muted">Estimate</p>)}
    </div>
  );
}
