"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { openRotation, RotationRoute } from "@/components/rotation/route";
import { Sheet } from "@/components/sheet";
import { useStageOverrides } from "@/components/shell/stage-view";
import { usePhone } from "@/components/ui/use-phone";
import { useViewport } from "@/components/ui/use-viewport";
import { openWardrobe } from "@/components/wardrobe/route";
import { WardrobeRoute } from "@/components/wardrobe/WardrobeRoute";
import { useOpened } from "@/motion/use-opening";
import { SLOTS } from "@/data/studio";
import { useGarments, useHydrated, useRotation, useStudio, useWardrobe } from "@/state";
import { saveLook } from "./actions";
import { ControlStrip } from "./ControlStrip";
import { endFitCheck, startFitCheck, useFitCheck } from "./fit-check";
import { ExportMenu } from "./ExportMenu";
import { LookCaption } from "./LookCaption";
import { Marker, useStageHover } from "./Marker";
import { OutfitPanel } from "./OutfitPanel";

// Only fetched when they are opened, so the studio starts with little.
const Rotation = dynamic(() => import("@/components/rotation/Rotation").then((m) => m.Rotation));
const Wardrobe = dynamic(() => import("@/components/wardrobe/Wardrobe").then((m) => m.Wardrobe));
const FitCheck = dynamic(() => import("./FitCheck").then((m) => m.FitCheck));

/** Room for the outfit information, its divider included. */
const COLUMN = 280;
/** Tab bar, control words, sheet handle, category words. */
const PHONE_FOOT = 48 + 44 + 24 + 44;

export function Studio() {
  const ready = useHydrated();
  const wardrobe = useWardrobe((w) => w.open), rotation = useRotation((r) => r.open), opened = useOpened(), checking = useFitCheck((f) => f.phase !== "off");
  // Leaving the page ends it, also when Next only hides the page.
  useEffect(() => endFitCheck, []);
  return (
    <main aria-busy={!ready} className={`pointer-events-none transition-opacity duration-300 [&>*:not(.pointer-events-none)]:pointer-events-auto ${opened ? "" : "opacity-0"}`}>
      {!ready ? <h1 className="sr-only">FORME fitting studio</h1> : wardrobe ? <Wardrobe /> : rotation ? <Rotation /> : <>
        <div inert={checking} className={`!pointer-events-none transition-opacity duration-300 [&>*:not(.pointer-events-none)]:pointer-events-auto ${checking ? "opacity-0 [&_*]:!pointer-events-none" : ""}`}><Controls /></div>
        {checking && <FitCheck />}
      </>}
      <Suspense fallback={null}><WardrobeRoute /><RotationRoute /></Suspense>
    </main>
  );
}

function Controls() {
  const phone = usePhone();
  const [, height] = useViewport();
  const s = useStudio();
  const { status, byId } = useGarments();
  const [pointed, setPointed] = useState<string | null>(null);
  useStageHover(setPointed);
  const [saving, setSaving] = useState(false);
  const [stop, setStop] = useState(0);
  const snaps = useMemo(() => [0, Math.round(height * 0.34)], [height]);
  // During the Fit Check the figure stands where the summary will leave room, so nothing jumps when the words arrive.
  const { phase, foot } = useFitCheck(), checking = phase !== "off", worn = s.outfit.items.length > 0;
  useStageOverrides(useMemo(() => ({ insets: checking ? (phone ? { top: 24, right: 0, bottom: foot + 8, left: 0 } : { top: 48, right: 344, bottom: 40, left: 0 }) : phone ? { top: 48, right: 0, bottom: PHONE_FOOT + snaps[stop], left: 0 } : { top: 64, right: COLUMN + 32, bottom: 64, left: 0 } }), [checking, foot, phone, snaps, stop]));
  const save = async () => { setSaving(true); try { await saveLook(); } finally { setSaving(false); } };

  const strip = (
    <ControlStrip pose={s.outfit.pose} onPose={s.setPose} appearance={s.outfit.appearance} scene={s.scene} onStudio={s.setStudio}
      lighting={s.lighting} onLighting={s.setLighting} onDragStart={s.begin} onDragEnd={s.commit} />
  );
  const history = (s.past.length > 0 || s.future.length > 0) && (
    <span className="flex">
      <button type="button" data-testid="undo" aria-label="Undo" disabled={!s.past.length} onClick={s.undo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="undo" /></button>
      <button type="button" data-testid="redo" aria-label="Redo" disabled={!s.future.length} onClick={s.redo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="redo" /></button>
    </span>
  );
  const caption = <LookCaption number={s.outfit.number} name={s.outfit.name} onOpen={openRotation} />;

  if (phone) return (
    <>
      <header className="fixed inset-x-0 top-0 z-chrome flex h-[calc(56px+var(--safe-top))] items-center gap-4 px-4 pt-[var(--safe-top)]">
        <Wordmark height={14} title="FORME" /><span className="flex-1" />{history}
        <Link href="/import" data-testid="open-import" className="btn">Import</Link>
        <button type="button" data-testid="save-outfit" className="btn" disabled={saving} onClick={() => void save()}>Save</button>
      </header>
      <div className="fixed left-4 top-[calc(44px+var(--safe-top))] z-chrome">{caption}</div>
      {worn && status === "ready" && <button type="button" data-testid="fit-check-start" className="btn btn-solid !fixed right-4 top-[calc(56px+var(--safe-top))] z-chrome" onClick={startFitCheck}>Fit Check</button>}
      <Sheet label="Outfit" snaps={snaps} index={stop} onSnap={setStop} bottom="calc(92px + var(--safe-bottom))" header={
        <nav aria-label="Clothes" className="flex justify-between gap-5">
          {SLOTS.map((x) => <button key={x.id} type="button" data-testid={`slot-${x.id}`} className="btn" disabled={status !== "ready"} onClick={() => openWardrobe(x.id)}>{x.name}</button>)}
        </nav>
      }><div className="py-3"><OutfitPanel /></div></Sheet>
      <div className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-sheet bg-surface px-4"><div className="overflow-x-auto [scrollbar-width:none]">{strip}</div></div>
    </>
  );
  return (
    <>
      {pointed && byId[pointed] && <Marker id={pointed} name={byId[pointed].name} />}
      <div className="fixed left-gutter top-[104px] z-chrome">{caption}</div>
      <aside aria-label="Outfit" className="fixed bottom-[104px] right-gutter top-[104px] z-chrome flex flex-col justify-between gap-6 border-l border-line pl-7" style={{ width: COLUMN }}>
        <div className="-mr-2 min-h-0 overflow-y-auto pr-2"><OutfitPanel onPoint={setPointed} /></div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          {worn && <button type="button" data-testid="fit-check-start" className="btn btn-solid" disabled={status !== "ready"} onClick={startFitCheck}>Fit Check</button>}
          <button type="button" data-testid="save-outfit" className="btn" disabled={saving} onClick={() => void save()}>{saving ? "Saving" : "Save look"}</button><ExportMenu />{history}
        </div>
      </aside>
      <div className="fixed bottom-2.5 left-gutter z-chrome flex overflow-x-auto [scrollbar-width:none]" style={{ right: `calc(${COLUMN}px + 2 * var(--gutter))` }}><div className="mx-auto">{strip}</div></div>
    </>
  );
}
