"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { Panel } from "@/components/rack/Panel";
import { StyleMe } from "@/components/rack/StyleMe";
import { stageControls, useStageOverrides } from "@/components/shell/stage-view";
import { usePhone } from "@/components/ui/use-phone";
import { VIEWS } from "@/data/studio";
import { useOpened } from "@/motion/use-opening";
import { useGarments, useHydrated, useStudio } from "@/state";
import { saveLook } from "./actions";
import { ControlStrip } from "./ControlStrip";
import { endFitCheck, startFitCheck, useFitCheck } from "./fit-check";
import { ExportMenu } from "./ExportMenu";
import { LookCaption } from "./LookCaption";
import { Marker, useStageHover } from "./Marker";
import { Modes } from "./Modes";
import { OutfitPanel } from "./OutfitPanel";
import { StudioMore } from "./StudioMore";

// Only fetched when it is opened, so the studio starts with little.
const FitCheck = dynamic(() => import("./FitCheck").then((m) => m.FitCheck));

/** Room for the outfit information, its divider included. */
const COLUMN = 280;
/** Phone: header with the look's name; two rows of words above the tab bar. */
const HEAD = 96, FOOT = 48 + 88 + 8;

export function Studio() {
  const ready = useHydrated(), opened = useOpened(), checking = useFitCheck((f) => f.phase !== "off");
  // Leaving the page ends it, also when Next only hides the page.
  useEffect(() => endFitCheck, []);
  return (
    <main aria-busy={!ready} className={`pointer-events-none transition-opacity duration-300 ${opened ? "" : "opacity-0"}`}>
      {!ready ? <h1 className="sr-only">FORME fitting studio</h1> : <>
        <div inert={checking} className={`transition-opacity duration-300 ${checking ? "opacity-0" : "[&_a]:pointer-events-auto [&_aside]:pointer-events-auto [&_button]:pointer-events-auto"}`}><Controls /></div>
        {checking && <div className="[&_aside]:pointer-events-auto"><FitCheck /></div>}
      </>}
    </main>
  );
}

function Controls() {
  const phone = usePhone(), s = useStudio(), { status, byId } = useGarments();
  const [pointed, setPointed] = useState<string | null>(null), [saving, setSaving] = useState(false), [panel, setPanel] = useState<"style" | "pieces" | null>(null);
  useStageHover(setPointed);
  useLayoutEffect(() => () => setPanel(null), []);
  // During the Fit Check the figure stands where the summary will leave room, so nothing jumps when the words arrive.
  const { phase, foot } = useFitCheck(), checking = phase !== "off", worn = s.outfit.items.length > 0;
  useStageOverrides(useMemo(() => ({ insets: checking ? (phone ? { top: 24, right: 0, bottom: foot + 8, left: 0 } : { top: 48, right: 344, bottom: 40, left: 0 }) : phone ? { top: HEAD, right: 0, bottom: FOOT, left: 0 } : { top: 72, right: COLUMN + 32, bottom: 72, left: 0 } }), [checking, foot, phone]));
  const save = async () => { setSaving(true); try { await saveLook(); } finally { setSaving(false); } };

  const step = (id: "undo" | "redo", name: string, run: () => void, can: boolean) => <button type="button" data-testid={id} aria-label={name} disabled={!can} onClick={run} className="grid size-11 place-items-center disabled:opacity-35"><Icon name={id} /></button>;
  const history = <span className="flex">{step("undo", "Undo", s.undo, s.past.length > 0)}{step("redo", "Redo", s.redo, s.future.length > 0)}</span>;
  const style = <button type="button" data-testid="studio-style" className="btn" onClick={() => setPanel("style")}>Style Me</button>;
  const check = <button type="button" data-testid="fit-check-start" className="btn" disabled={!worn || status !== "ready"} onClick={startFitCheck}>Fit Check</button>;
  const keep = <button type="button" data-testid="save-outfit" className="btn btn-solid" disabled={saving || !worn} onClick={() => void save()}>{saving ? "Saving" : "Save Look"}</button>;
  const caption = <LookCaption number={s.outfit.number} name={s.outfit.name} />;
  const sheets = (
    <>
      <Panel open={panel === "style"} onClose={() => setPanel(null)} title="Style Me"><StyleMe /><Link href="/stylist" data-testid="open-stylist" className="btn text-muted">Ask for something specific</Link></Panel>
      <Panel open={panel === "pieces"} onClose={() => setPanel(null)} title="Outfit"><OutfitPanel /></Panel>
    </>
  );

  if (phone) return (
    <>
      <header className="fixed inset-x-0 top-0 z-chrome px-4 pt-[var(--safe-top)]">
        <div className="flex h-14 items-center justify-between"><Wordmark height={14} title="FORME" /><Modes /></div>
        <div className="-mt-1">{caption}</div>
      </header>
      <div className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-chrome px-4 pb-1">
        <div role="toolbar" aria-label="Mannequin" className="flex items-center justify-between">
          <span className="-ml-3">{history}</span>
          <button type="button" className="btn" onClick={() => stageControls()?.rotateBy(Math.PI / 4, true)}>Turn</button>
          {VIEWS.filter((v) => v.id !== "threequarter").map((v) => <button key={v.id} type="button" data-testid={`view-${v.id}`} className="btn" onClick={() => stageControls()?.setView(v.id, true)}>{v.name}</button>)}
          <Link href="/body" data-testid="open-body" className="btn">Body</Link>
          <StudioMore onPieces={() => setPanel("pieces")} />
        </div>
        <div className="flex items-center justify-between">{style}{check}<Link href="/compare" data-testid="open-compare" className="btn">Compare</Link>{keep}</div>
      </div>
      {sheets}
    </>
  );
  return (
    <>
      {pointed && byId[pointed] && <Marker id={pointed} name={byId[pointed].name} />}
      <div className="fixed left-gutter top-[104px] z-chrome">{caption}</div>
      <aside aria-label="Outfit" className="fixed bottom-[104px] right-gutter top-[104px] z-chrome flex flex-col justify-between gap-6 border-l border-line pl-7" style={{ width: COLUMN }}>
        <div className="grid min-h-0 content-start gap-4"><Modes /><div className="-mr-2 min-h-0 overflow-y-auto pr-2"><OutfitPanel onPoint={setPointed} /></div></div>
        <div className="grid gap-2">
          <div className="flex items-center gap-x-6">{style}{check}<ExportMenu /></div>
          <div className="flex items-center justify-between">{keep}{history}</div>
        </div>
      </aside>
      <div className="fixed bottom-2.5 left-gutter z-chrome flex overflow-x-auto [scrollbar-width:none]" style={{ right: `calc(${COLUMN}px + 2 * var(--gutter))` }}><div className="mx-auto">
        <ControlStrip pose={s.outfit.pose} onPose={s.setPose} appearance={s.outfit.appearance} scene={s.scene} onStudio={s.setStudio} lighting={s.lighting} onLighting={s.setLighting} onDragStart={s.begin} onDragEnd={s.commit} />
      </div></div>
      {sheets}
    </>
  );
}
