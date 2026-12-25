"use client";
import { DAY_STOPS, clockLabel } from "@/lib/daylight";
import { useLens, useStageLight } from "@/state";

/** Time of day and silhouette: ways of looking, never saved with the outfit. */
export function LensMenu() {
  const { hour, indoor, silhouette, setHour, setIndoor, setSilhouette } = useLens();
  const { day } = useStageLight();
  const word = "btn text-muted aria-pressed:text-ink", off = hour === null && !indoor;
  return (
    <div role="group" aria-label="Time of day" className="mb-3 border-b border-line pb-3">
      <p className="text-small text-ink-soft">Time of day{day && <span className="text-muted">, {day.label.toLowerCase()}{hour !== null && !indoor ? ` ${clockLabel(hour)}` : ""}</span>}</p>
      <div className="flex flex-wrap gap-x-4">
        <button type="button" aria-pressed={off} className={word} onClick={() => { setHour(null); }}>Off</button>
        {DAY_STOPS.map((s) => <button key={s.hour} type="button" aria-pressed={!indoor && hour === s.hour} className={word} onClick={() => setHour(s.hour)}>{s.name}</button>)}
        <button type="button" aria-pressed={indoor} className={word} onClick={() => setIndoor(!indoor)}>Indoor</button>
      </div>
      {hour !== null && !indoor && <input type="range" aria-label="Hour" aria-valuetext={clockLabel(hour)} min={0} max={24} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="h-11 w-full accent-[var(--ink)]" />}
      <button type="button" aria-pressed={silhouette} className={word} onClick={() => setSilhouette(!silhouette)}>Silhouette only</button>
    </div>
  );
}
