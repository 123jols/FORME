"use client";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createDrum } from "./drum";
import { useDetentDrag } from "./use-detent-drag";
import styles from "./wheel.module.css";

export interface WheelProps {
  label: string; value: number; min: number; max: number; step: number;
  /** Fires at every detent, also while the drum coasts. */ onChange(value: number): void;
  /** Fires once per gesture. Group undo here. */ onCommit?(value: number): void;
  /** Shown after the number. */ unit?: string;
  format?(v: number): string; parse?(text: string): number | null;
  /** Numeral engraved on the drum. */ tick?(v: number): string;
  /** Spoken value. */ speak?(v: number): string;
  /** Steps between numbered ticks. */ majorEvery?: number; mediumEvery?: number;
  orientation?: "horizontal" | "vertical"; size?: "large" | "compact"; disabled?: boolean;
  /** On the slider element. */ testId?: string;
}

const plain = (v: number) => String(Math.round(v * 100) / 100);
const toNumber = (t: string) => { const n = Number(t.trim().replace(",", ".")); return t.trim() && Number.isFinite(n) ? n : null; };

export function Wheel({
  label, value, min, max, step, onChange, onCommit, unit = "", format = plain, parse = toNumber, tick = plain,
  speak = (v) => `${format(v)} ${unit}`.trim(), majorEvery = 10, mediumEvery = 5,
  orientation = "horizontal", size = "large", disabled = false, testId,
}: WheelProps) {
  const id = useId();
  const vertical = orientation === "vertical";
  const drum = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paint = useRef<((v: number) => void) | null>(null);
  const shown = useRef(value);
  const [entry, setEntry] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);

  const draw = useCallback((v: number) => { shown.current = v; paint.current?.(v); }, []);
  const { pointer, moveTo, endHold, current } = useDetentDrag({ el: drum, value, min, max, step, vertical, disabled, draw, onChange, onCommit });

  const tickRef = useRef(tick);
  useEffect(() => { tickRef.current = tick; });

  useEffect(() => {
    const c = canvas.current, box = drum.current;
    const ctx = c?.getContext("2d");
    if (!c || !box || !ctx) return;
    let live = true;
    const build = () => {
      const { clientWidth: w, clientHeight: h } = box;
      if (!w || !h) return;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      paint.current = createDrum(ctx, {
        length: vertical ? h : w, breadth: vertical ? w : h, vertical, dpr, step, major: majorEvery, medium: mediumEvery, min, max,
        tick: (v) => tickRef.current(v), fontFamily: getComputedStyle(box).fontFamily,
      });
      paint.current(shown.current);
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(box);
    void document.fonts.ready.then(() => { if (live) build(); });
    return () => { live = false; ro.disconnect(); };
  }, [vertical, step, majorEvery, mediumEvery, min, max]);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
    const by = e.shiftKey ? majorEvery : 1;
    const next: Record<string, number> = {
      ArrowRight: current() + step * by, ArrowUp: current() + step * by,
      ArrowLeft: current() - step * by, ArrowDown: current() - step * by,
      PageUp: current() + step * majorEvery, PageDown: current() - step * majorEvery, Home: min, End: max,
    };
    if (e.key in next) { e.preventDefault(); moveTo(next[e.key], true); }
    else if (/^\d$/.test(e.key)) { e.preventDefault(); setEntry(e.key); }
    else if (e.key === "Enter") { e.preventDefault(); setEntry(format(value)); }
  }

  function submit(refocus: boolean) {
    if (entry === null) return;
    const v = parse(entry);
    if (v === null || v < min - step || v > max + step) {
      if (refocus) { setInvalid(true); return; }
    } else moveTo(v);
    close(refocus);
  }
  function close(refocus: boolean) {
    setEntry(null); setInvalid(false);
    if (refocus) drum.current?.focus();
  }

  return (
    <div className={styles.wheel} data-orientation={orientation} data-size={size} data-disabled={disabled || undefined}>
      <div className={styles.head}>
        <span id={`${id}-l`} className={styles.label}>{label}</span>
        {entry === null ? (
          <button type="button" className={styles.readout} disabled={disabled} aria-label={`${label}, ${speak(value)}. Type a value`} onClick={() => setEntry(format(value))}>
            <span className={styles.number}>{format(value)}</span>
            {unit && <span className={styles.unit}>{unit}</span>}
          </button>
        ) : (
          <span className={styles.readout}>
            <input
              className={styles.entry} autoFocus value={entry} inputMode="decimal" aria-label={`${label}${unit ? ` in ${unit}` : ""}`}
              aria-invalid={invalid} aria-describedby={invalid ? `${id}-e` : undefined}
              onFocus={(e) => { if (entry.length > 1) e.target.select(); }}
              onChange={(e) => { setEntry(e.target.value); setInvalid(false); }}
              onBlur={() => submit(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); submit(true); }
                if (e.key === "Escape") { e.stopPropagation(); close(true); }
              }}
            />
            {unit && <span className={styles.unit}>{unit}</span>}
          </span>
        )}
      </div>
      <div className={styles.housing}>
        <div
          ref={drum} className={styles.drum} role="slider" data-testid={testId} tabIndex={disabled ? -1 : 0} aria-labelledby={`${id}-l`}
          aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={speak(value)}
          aria-orientation={orientation} aria-disabled={disabled || undefined}
          onKeyDown={onKeyDown} onKeyUp={endHold} onBlur={endHold} {...pointer}
        >
          <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
        </div>
        <span className={styles.index} aria-hidden="true" />
      </div>
      {invalid && <p id={`${id}-e`} className={styles.error} role="alert">Enter {format(min)} to {format(max)}{unit && ` ${unit}`}</p>}
    </div>
  );
}
