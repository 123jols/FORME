"use client";
import { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/brand";
import { stageControls, useStageOverrides, useStageView } from "@/components/shell/stage-view";
import { MobileTop } from "@/components/shell/Nav";
import { toast } from "@/components/shell/toast";
import { BodyProfiles } from "@/components/studio/BodyProfiles";
import { HeightRuler } from "@/components/studio/HeightRuler";
import { usePhone } from "@/components/ui/use-phone";
import type { BodyKey, BodyRegion } from "@/contracts";
import { BODY_NOTE, MODELS, REGIONS, SHAPES, SILHOUETTES } from "@/data/body";
import { FINISHES, FITS, VIEWS } from "@/data/studio";
import { bodyValue, measuresFor, modelOf, rangeOf } from "@/lib/body";
import { usePrefs, useShownBody, useStageItems, useStudio } from "@/state";
import { heldMeasures, type Held } from "./held";
import { Measure, sayMeasure } from "./Measure";
import { Tape } from "./Tape";

const PANEL = 384;
/** Regions the camera comes closer for. Arms and legs need the whole figure. */
const CLOSE = new Set<BodyRegion>(["upper", "waist"]), LONG = new Set<BodyKey>(["arm", "leg", "inseam"]);
const word = "btn text-muted aria-pressed:text-ink aria-pressed:underline";

/** Screen 2: the body itself. Every change is kept at once; Save My Body sets the point Compare goes back to. */
export function MyBody({ onModel }: { onModel(): void }) {
  const phone = usePhone(), s = useStudio(), { body, comparingBody } = s, shown = useShownBody(), worn = useStageItems(), pose = useStudio((x) => x.outfit.pose);
  const { units, setPrefs } = usePrefs(), model = modelOf(body);
  const [region, setRegion] = useState<BodyRegion>("overview"), [active, setActive] = useState<BodyKey | null>(null), [clothes, setClothes] = useState(false), [held, setHeld] = useState<Held[]>([]);
  const keys = measuresFor(region, model), dressed = clothes || !body.model, close = CLOSE.has(region) && !(active && LONG.has(active));
  const { markBody, compareBody } = s;

  useEffect(() => { markBody(); return () => compareBody(false); }, [markBody, compareBody, body.id]);
  useStageOverrides(useMemo(() => ({
    figures: [{ id: "main", items: dressed ? worn : [], measurements: shown.measurements, model: shown.model, finish: shown.finish, pose: dressed ? pose : "relaxed" as const }],
    camera: { focal: 85, framing: close ? "waist" as const : "full" as const, orthographic: false },
    insets: phone ? { top: 56, right: 60, bottom: 48 + PANEL + 8, left: 0 } : { top: 72, right: 440, bottom: 72, left: 0 },
  }), [phone, shown, dressed, worn, pose, close]));

  // Once the hand rests, the mannequin is asked what it really measures.
  const controls = useStageView((v) => v.controls);
  useEffect(() => {
    if (comparingBody || !controls) return;
    const timer = setTimeout(() => setHeld(heldMeasures(body, controls.measure().body)), 700);
    return () => clearTimeout(timer);
  }, [body, comparingBody, controls]);

  const compare = (on: boolean) => () => compareBody(on);
  const history = (
    <span className="flex">
      <button type="button" data-testid="undo" aria-label="Undo" disabled={!s.past.length} onClick={s.undo} className="grid size-11 place-items-center disabled:opacity-30"><Icon name="undo" /></button>
      <button type="button" data-testid="redo" aria-label="Redo" disabled={!s.future.length} onClick={s.redo} className="grid size-11 place-items-center disabled:opacity-30"><Icon name="redo" /></button>
    </span>
  );
  const shapes = body.model ? SHAPES[body.model] : SILHOUETTES;
  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto">
      <div className="fixed inset-x-0 top-0 z-chrome flex items-center justify-between px-4 md:hidden"><MobileTop title="My Body" back="/studio" /><span className="pt-[var(--safe-top)]">{history}</span></div>
      {region === "overview" && <HeightRuler height={shown.measurements.height} range={rangeOf("height", model)} units={units} onChange={(v) => s.setMeasure("height", v)} onDragStart={s.begin} onDragEnd={s.commit} />}
      {active && !comparingBody && <Tape measure={active} value={sayMeasure(active, bodyValue(body, active), units)} />}

      <section data-testid="edit-panel" aria-label="Body" style={phone ? { height: PANEL } : undefined}
        className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-panel flex flex-col bg-surface md:inset-x-auto md:bottom-0 md:right-0 md:top-bar md:w-[400px] md:bg-paper md:rule-l">
        <div className="hidden items-center justify-between px-10 pt-6 md:flex"><h1 className="font-display text-title">My Body</h1>{history}</div>
        <div role="toolbar" aria-label="Turn the mannequin" className="flex shrink-0 justify-between px-4 rule-b md:fixed md:bottom-4 md:left-6 md:grid md:justify-items-start md:border-0">
          {VIEWS.filter((v) => v.id !== "threequarter").map((v) => <button key={v.id} type="button" className="btn" onClick={() => stageControls()?.setView(v.id, true)}>{v.name}</button>)}
          {body.model && worn.length > 0 && <button type="button" data-testid="body-clothes" aria-pressed={clothes} className={word} onClick={() => setClothes(!clothes)}>Clothes</button>}
        </div>
        <div role="group" aria-label="Region" className="[scrollbar-width:none] flex shrink-0 gap-6 overflow-x-auto px-4 md:gap-4 md:overflow-visible md:pl-10 md:pr-2 md:pt-3">
          {REGIONS.filter((r) => measuresFor(r.id, model).length).map((r) => <button key={r.id} type="button" data-testid={`region-${r.id}`} aria-pressed={region === r.id} className={`${word} shrink-0`}
            onClick={() => { setRegion(r.id); setActive(r.id === "overview" ? null : measuresFor(r.id, model)[0]); }}>{r.name}</button>)}
        </div>

        <div key={region} className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-4 pb-6 pt-3 md:px-10">
          {held.length > 0 && <p role="status" data-testid="body-held" className="text-small">{held.map((h) => `${h.label} is held at ${sayMeasure(h.key, h.got, units)} instead of ${sayMeasure(h.key, h.asked, units)}.`).join(" ")} {held.length > 1 ? "These are" : "This is"} the nearest the mannequin comes with the other measures.</p>}
          {keys.map((k) => <Measure key={k} measure={k} large={region === "overview"} onActive={setActive} />)}
          {region === "overview" ? <>
            <p className="text-small text-ink-soft">{BODY_NOTE}</p>
            <Words label="Units" value={units} options={[{ id: "metric", name: "cm, kg" }, { id: "imperial", name: "ft, lb" }]} onPick={(id) => setPrefs({ units: id })} />
            <div><p className="text-small text-ink-soft">Mannequin</p><div className="flex gap-5"><span className="flex min-h-hit items-center">{MODELS.find((m) => m.id === model)!.name}</span><button type="button" data-testid="body-model" className="btn text-muted" onClick={onModel}>Change</button></div></div>
            <Words label="Starting shape" value={body.silhouette} options={shapes} onPick={body.model ? s.startFrom : s.setSilhouette} />
            <Words label="Preferred fit" value={body.preferredFit} options={FITS} onPick={(preferredFit) => s.setBodyDetails({ preferredFit })} />
            <Words label="Finish" value={body.finish} options={FINISHES} onPick={s.setFinish} />
            <BodyProfiles />
          </> : <p className="text-small text-ink-soft">Estimates follow height and weight. Set your own number and it stays.</p>}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-4 px-4 py-2 rule-t md:px-10 md:py-4">
          <span className="flex gap-5">
            <button type="button" data-testid="body-compare" aria-pressed={comparingBody} className="btn touch-none select-none" onPointerDown={compare(true)} onPointerUp={compare(false)} onPointerCancel={compare(false)} onPointerLeave={compare(false)}
              onContextMenu={(e) => e.preventDefault()} onBlur={compare(false)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); compareBody(true); } }} onKeyUp={compare(false)}>
              {comparingBody ? "Before" : "Compare"}
            </button>
            <button type="button" data-testid="body-reset" className="btn" onClick={s.resetBody}>Reset</button>
          </span>
          <button type="button" data-testid="body-save" className="btn btn-solid" onClick={() => { s.commit(); markBody(); toast("Your body is saved."); }}>Save My Body</button>
        </div>
      </section>
    </main>
  );
}

function Words<T extends string>({ label, value, options, onPick }: { label: string; value: T | undefined; options: readonly { id: T; name: string }[]; onPick(id: T): void }) {
  return (
    <div role="group" aria-label={label}>
      <p className="text-small text-ink-soft">{label}</p>
      <div className="flex flex-wrap gap-x-5">{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)} className={word}>{o.name}</button>)}</div>
    </div>
  );
}
