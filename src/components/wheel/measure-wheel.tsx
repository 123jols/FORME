"use client";
import { Wheel, type WheelProps } from "./wheel";
import { scaleFor, snapToStep, type MeasureKind, type UnitSystem } from "./units";

export interface MeasureWheelProps extends Pick<WheelProps, "label" | "orientation" | "size" | "disabled" | "testId"> {
  measure: MeasureKind; system: UnitSystem;
  /** Always cm or kg, like the limits. */ value: number; min: number; max: number;
  onChange(value: number): void; onCommit?(value: number): void;
}

/** A wheel for a stored measurement. Switching units never changes the stored value. */
export function MeasureWheel({ measure, system, value, min, max, onChange, onCommit, ...rest }: MeasureWheelProps) {
  const s = scaleFor(system, measure);
  const lo = s.toDisplay(min), hi = s.toDisplay(max);
  return (
    <Wheel
      {...rest} unit={s.unit} step={s.step} majorEvery={s.major} mediumEvery={s.medium}
      min={snapToStep(lo, s.step, lo, hi)} max={snapToStep(hi, s.step, lo, hi)} value={s.toDisplay(value)}
      format={s.format} parse={s.parse} tick={s.tick} speak={s.speak}
      onChange={(v) => onChange(s.toStored(v))} onCommit={onCommit && ((v) => onCommit(s.toStored(v)))}
    />
  );
}
