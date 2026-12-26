"use client";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Measure, sayMeasure } from "@/components/body/Measure";
import { ModelChoice } from "@/components/body/ModelChoice";
import { Tape } from "@/components/body/Tape";
import { stageControls, useStageOverrides } from "@/components/shell/stage-view";
import { HeightRuler } from "@/components/studio/HeightRuler";
import type { BodyKey, BodyRegion, FitId, Outfit, OutfitItem, StyleTagId } from "@/contracts";
import { BODY_NOTE, MEASUREMENT_LABELS, REGIONS, SHAPES } from "@/data/body";
import { FITS, VIEWS } from "@/data/studio";
import { SIGNUP_STYLES } from "@/data/styles";
import { bodyValue, measuresFor, modelOf, rangeOf } from "@/lib/body";
import { createPlayer, revealLine } from "@/motion/runway";
import { prefersReducedMotion } from "@/motion/use-reduced-motion";
import { useGarments, useLibrary, usePrefs, useShownBody, useStudio } from "@/state";
import { firstLook } from "./first-look";
import { Sheet } from "./Sheet";
import { standFor, standOn, useScreen, type Scene, type Screen } from "./screen";

const SOLID = "btn btn-solid h-cta w-full", word = "btn text-muted aria-pressed:text-ink aria-pressed:underline";
const BARE: OutfitItem[] = [];

/** The person's own mannequin at the place this screen gives it. */
export function useFigure(scene: Scene, items: OutfitItem[], o: { close?: boolean; pose?: Outfit["pose"] } = {}) {
  const s = useScreen(), body = useShownBody(), { close = false, pose = "relaxed" } = o;
  useStageOverrides(useMemo(() => {
    const at = standOn(s, standFor(scene, s), body.measurements.height);
    return { appearance: "porcelain" as const, scene: null, figures: [{ id: "main", items, measurements: body.measurements, model: modelOf(body), finish: body.finish, pose }], ...at, ...(close ? { camera: { ...at.camera, framing: "waist" as const } } : {}) };
  }, [s, scene, body, items, close, pose]));
  return s;
}
/** Desktop: everything in the left column. Phone and tablet: the title above the figure, the controls below it. */
function Frame({ s, title, sentence, children, wide }: { s: Screen; title: string; sentence?: string; children: ReactNode; wide?: boolean }) {
  const desk = s.kind === "desktop", head = <div><h1 className={`font-display ${!desk && s.width < 380 ? "text-[27px] leading-tight" : "text-headline"}`}>{title}</h1>{sentence && <p className="pt-1 text-small text-ink-soft md:pt-3 md:text-body">{sentence}</p>}</div>;
  const shown = "transition-[opacity,translate] duration-200 delay-150 starting:translate-y-2 starting:opacity-0";
  if (desk) return <section className={`fixed bottom-10 z-panel grid w-form gap-5 ${shown}`} style={{ left: s.gutter }}>{head}{children}</section>;
  return <>{!wide && <div className={`pointer-events-none fixed inset-x-0 z-chrome ${shown}`} style={{ top: 64 + s.safeTop, paddingInline: s.gutter }}>{head}</div>}
    <section className={`fixed inset-x-0 z-panel mx-auto grid max-w-[472px] ${shown}`} style={{ bottom: 8 + s.safeBottom, paddingInline: s.gutter }}>{wide && head}{children}</section></>;
}
const turn = (id: "front" | "side" | "back") => () => stageControls()?.setView(id, true);

export function ChooseModel({ onNext }: { onNext(skipped?: boolean): void }) {
  const s = useFigure("mannequin", BARE), body = useStudio((x) => x.body), chooseModel = useStudio((x) => x.chooseModel), model = modelOf(body);
  useEffect(() => { stageControls()?.setView("front", true); }, []);
  const settle = (skipped?: boolean) => { if (!body.model) chooseModel(model); onNext(skipped); };
  return (
    <>
      <Frame s={s} title="Choose your mannequin." sentence="Start with the shape that feels right for you.">
        <ModelChoice model={model} onChoose={chooseModel} className={s.kind === "desktop" ? "[&>[role=radiogroup]]:justify-start" : ""} />
        <div role="group" aria-label="Turn the mannequin" className="relative flex justify-center gap-8 lg:justify-start">{VIEWS.filter((v) => v.id !== "threequarter").map((v) => <button key={v.id} type="button" className="btn text-ink-soft" onClick={turn(v.id as "front")}>{v.name}</button>)}</div>
        <div className="relative grid"><button type="button" data-testid="step-next" className={SOLID} onClick={() => settle()}>Customize My Mannequin</button><button type="button" data-testid="step-skip" className="btn justify-self-center" onClick={() => settle(true)}>Use Default</button></div>
      </Frame>
    </>
  );
}

export function ChooseShape({ onNext }: { onNext(skipped?: boolean): void }) {
  const s = useFigure("silhouette", BARE), { body, startFrom } = useStudio(), shapes = SHAPES[modelOf(body)].filter((x) => x.id !== "custom"), row = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = row.current, on = el?.querySelector<HTMLElement>("[aria-pressed=true]"); if (el && on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: prefersReducedMotion() ? "auto" : "smooth" }); }, [body.silhouette]);
  const desk = s.kind === "desktop";
  return (
    <Frame s={s} title="Find your silhouette." sentence="Choose a starting point. You can adjust everything later.">
      <div ref={row} role="group" aria-label="Starting shape" className={desk ? "flex flex-wrap gap-x-6" : "relative -mx-4 flex gap-7 overflow-x-auto px-[45%] [scrollbar-width:none]"}>
        {shapes.map((x) => <button key={x.id} type="button" data-testid={`shape-${x.id}`} aria-pressed={body.silhouette === x.id} onClick={() => startFrom(x.id)} className={`${word} shrink-0 ${body.silhouette === x.id ? "text-[19px]" : ""}`}>{x.name}</button>)}
      </div>
      <button type="button" data-testid="step-next" className={`${SOLID} mt-3`} onClick={() => onNext()}>Continue</button>
      <button type="button" data-testid="step-skip" className="btn justify-self-center" onClick={() => onNext(true)}>Skip for Now</button>
    </Frame>
  );
}

export function Measures({ onNext }: { onNext(skipped?: boolean): void }) {
  const [region, setRegion] = useState<BodyRegion | null>(null), [key, setKey] = useState<BodyKey | null>(null);
  const s = useFigure("measures", BARE, { close: region === "upper" || region === "waist" }), st = useStudio(), { body, markBody, compareBody } = st, { units, setPrefs } = usePrefs(), model = modelOf(body), desk = s.kind === "desktop";
  useEffect(() => { markBody(); return () => compareBody(false); }, [markBody, compareBody]);
  const pick = (r: BodyRegion | null) => { setRegion(r); setKey(r ? measuresFor(r, model)[0] : null); };
  const unit = <div role="group" aria-label="Units" className="flex gap-5">{(["metric", "imperial"] as const).map((u) => <button key={u} type="button" aria-pressed={units === u} className={word} onClick={() => setPrefs({ units: u })}>{u === "metric" ? "cm, kg" : "ft, lb"}</button>)}</div>;
  const row = "-mx-4 flex gap-6 overflow-x-auto px-4 [scrollbar-width:none] [&>*]:shrink-0";
  return (
    <>
      {!region && <HeightRuler height={body.measurements.height} range={rangeOf("height", model)} units={units} onChange={(v) => st.setMeasure("height", v)} onDragStart={st.begin} onDragEnd={st.commit} />}
      {key && !st.comparingBody && <Tape measure={key} value={sayMeasure(key, bodyValue(body, key), units)} />}
      <Frame s={s} title="Made to your measurements." sentence="Adjust your mannequin to look more like you.">
        <div className={desk ? "grid gap-3" : "-mx-4 grid bg-paper px-4 pt-2"} style={desk ? undefined : { boxShadow: "0 calc(8px + var(--safe-bottom)) 0 var(--ground)" }}>
          {region ? <>
            <div role="group" aria-label="Region" className={row}>{REGIONS.filter((r) => r.id !== "overview" && measuresFor(r.id, model).length).map((r) => <button key={r.id} type="button" aria-pressed={region === r.id} className={word} onClick={() => pick(r.id)}>{r.name}</button>)}</div>
            <div role="group" aria-label="Measure" className={row}>{measuresFor(region, model).map((k) => <button key={k} type="button" aria-pressed={k === key} className={word} onClick={() => setKey(k)}>{MEASUREMENT_LABELS[k]}</button>)}</div>
            {key && <Measure key={key} measure={key} onActive={() => {}} />}
          </> : <>{desk && <Measure measure="height" large onActive={() => {}} />}<Measure measure="weight" large={desk} onActive={() => {}} />{desk && <p className="text-small text-muted">{BODY_NOTE}</p>}</>}
          <div className="flex flex-wrap items-center justify-between gap-x-5">
            <button type="button" data-testid="fine-tune" className="btn" onClick={() => pick(region ? null : "upper")}>{region ? "Height and weight" : "Fine-tune my body"}</button>
            {region ? <button type="button" className="btn touch-none select-none" onContextMenu={(e) => e.preventDefault()} onPointerDown={() => compareBody(true)} onPointerUp={() => compareBody(false)} onPointerLeave={() => compareBody(false)} onPointerCancel={() => compareBody(false)}
              onBlur={() => compareBody(false)} onKeyUp={() => compareBody(false)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); compareBody(true); } }}>{st.comparingBody ? "Before" : "Compare"}</button> : unit}
          </div>
          {!desk && !region && <p className="pb-2 text-small text-muted">An approximation, not a size guarantee.</p>}
          <button type="button" data-testid="step-next" className={SOLID} onClick={() => { st.commit(); onNext(); }}>Save My Measurements</button>
          <button type="button" data-testid="step-skip" className="btn justify-self-center" onClick={() => onNext(true)}>{"I'll do this later"}</button>
        </div>
      </Frame>
    </>
  );
}

/** What the mannequin wears in steps 5 and 6. */
function useLook(turnBy = 0): Outfit | null {
  const { byId } = useGarments(), styles = useLibrary((l) => l.preferences.styles), hint = useLibrary((l) => l.onboarding?.lookId), fit = useStudio((x) => x.body.preferredFit);
  return useMemo(() => firstLook(byId, { styles, hint, fit, turn: turnBy }), [byId, styles, hint, fit, turnBy]);
}

export function Style({ onNext }: { onNext(skipped?: boolean): void }) {
  const look = useLook(), s = useFigure("style", look?.items ?? BARE, { pose: look?.pose }), desk = s.kind === "desktop";
  const chosen = useLibrary((l) => l.preferences.styles) ?? [], setPreferences = useLibrary((l) => l.setPreferences), fit = useStudio((x) => x.body.preferredFit), setDetails = useStudio((x) => x.setBodyDetails);
  useEffect(() => { stageControls()?.setView("front", true); }, []);
  const toggle = (id: StyleTagId) => setPreferences({ styles: chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id] });
  const list = <div role="group" aria-label="Styles" className="grid grid-cols-2 gap-x-4">{SIGNUP_STYLES.map((t) => { const on = chosen.includes(t.id); return (
    <button key={t.id} type="button" data-testid={`style-${t.id}`} aria-pressed={on} onClick={() => toggle(t.id)} className={`btn !justify-start text-left ${desk ? "!min-h-9" : ""} ${on ? "" : "text-ink-soft"}`}>{on && <span aria-hidden className="size-1.5 bg-ink" />}<span className={on ? "underline" : ""}>{t.name}</span></button>); })}</div>;
  const fits = <div role="group" aria-label="Fit" className="flex justify-between rule-t">{FITS.filter((f) => f.id !== "extra").map((f) => <button key={f.id} type="button" aria-pressed={fit === f.id} className={word} onClick={() => setDetails({ preferredFit: f.id as FitId })}>{f.name}</button>)}</div>;
  const go = <button type="button" data-testid="step-next" className={SOLID} onClick={() => onNext()}>Create My First Look</button>, skip = <button type="button" data-testid="step-skip" className="btn justify-self-center" onClick={() => onNext(true)}>Skip for Now</button>;
  if (desk) return <Frame s={s} title="What's your style?" sentence="Choose the looks you'd actually wear.">{list}{fits}<div className="grid">{go}{skip}</div></Frame>;
  return <Sheet title="What's your style?" sentence="Choose the looks you'd actually wear." top={s.height - s.safeBottom - 468} action={<>{fits}<div className="pt-2" />{go}</>} after={skip}>{list}</Sheet>;
}

const ORDER = ["bottom", "top", "outer", "shoes", "accessories"] as const;
/** The first look comes together on the person's own mannequin. The words wait for the clothes, never the other way round. */
export function Reveal({ onEnter, onEdit }: { onEnter(look: Outfit | null): void; onEdit(): void }) {
  const [turnBy, setTurn] = useState(0), look = useLook(turnBy), { byId } = useGarments();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set()), [done, setDone] = useState(false), [late, setLate] = useState(false);
  const items = useMemo(() => {
    const group = (i: OutfitItem) => ({ top: "top", bottom: "bottom", outerwear: "outer", shoes: "shoes" } as Record<string, string>)[byId[i.garmentId]?.slot] ?? "accessories";
    return done ? look?.items ?? BARE : (look?.items ?? BARE).filter((i) => on.has(group(i)));
  }, [look, byId, on, done]);
  const s = useFigure("reveal", items, { pose: done ? look?.pose : "relaxed" }), has = !!look;

  const [player] = useState(() => createPlayer((v) => {
    const now = ORDER.filter((k) => (v[k] ?? 0) > 0);
    setOn((was) => (was.size === now.length && now.every((k) => was.has(k)) ? was : new Set(now)));
    stageControls()?.setYaw(((v.orbit ?? 0) * Math.PI) / 180, false);
  }, { reduced: prefersReducedMotion }));
  useEffect(() => {
    if (!has || done) return;
    player.play(revealLine, () => { stageControls()?.setYaw(0, false); setDone(true); });
    return () => player.stop();
  }, [player, has, done]);
  // While a piece is still on its way the clock stands.
  useEffect(() => {
    const stage = stageControls();
    if (done || !stage || !on.size) return;
    let open = true;
    const slow = setTimeout(() => setLate(true), 500), free = () => { if (open) { player.hold(false); setLate(false); } clearTimeout(slow); };
    player.hold(true);
    const frame = requestAnimationFrame(() => void stage.ready().then(free, free));
    return () => { open = false; clearTimeout(slow); cancelAnimationFrame(frame); player.hold(false); };
  }, [on, done, player]);

  if (has && !done) return (
    <>
      <button type="button" data-testid="reveal-skip" className="btn fixed z-chrome" style={{ right: s.gutter, top: 6 + s.safeTop }} onClick={() => player.skip()}>Skip</button>
      <p role="status" className="fixed inset-x-0 z-chrome text-center text-ink-soft" style={{ bottom: 120 + s.safeBottom }}>{late ? "Dressing" : ""}</p>
    </>
  );
  return (
    <Frame s={s} title="Meet your FORME." sentence={has ? "Your first look is ready." : "The clothes could not be loaded. You can dress it in a moment."} wide>
      <div className="grid pt-4">
        <button type="button" data-testid="enter-forme" className={SOLID} onClick={() => onEnter(look)}>Enter FORME</button>
        <div className="flex justify-between">{has && <button type="button" data-testid="another-look" className="btn" onClick={() => setTurn(turnBy + 1)}>Try Another Look</button>}<button type="button" className="btn" onClick={onEdit}>Edit My Mannequin</button></div>
      </div>
    </Frame>
  );
}
