"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { useStageOverrides, useStageView } from "@/components/shell/stage-view";
import { saveLook } from "@/components/studio/actions";
import { Pick } from "@/components/ui/Pick";
import { usePhone } from "@/components/ui/use-phone";
import { useViewport } from "@/components/ui/use-viewport";
import { WARDROBE_CATEGORIES, WARDROBE_DISPLAYS, WARDROBE_LIGHTS } from "@/data/studio";
import { recall } from "@/lib/wardrobe";
import { railFor, useGarments, useRack, useStudio, useWardrobe } from "@/state";
import { Caption } from "./Caption";
import { SCENE_DISPLAYS, shownDisplay } from "./displays";
import { Finder } from "./Finder";
import { GarmentList } from "./GarmentList";
import { GarmentThumb } from "./GarmentThumb";
import { Inspect } from "./Inspect";
import { RailButtons } from "./RailButtons";
import { RackWords } from "./RackWords";
import { closeWardrobe, openWardrobe } from "./route";
import { WearActions } from "./WearActions";

const TOP = 72, FOOT = 212;
type PhoneMode = "browse" | "fit";

export function Wardrobe() {
  const phone = usePhone();
  const w = useWardrobe();
  const { garments, byId } = useGarments();
  const { past, future, undo, redo, outfit } = useStudio();
  const noStage = useStageView((s) => s.error !== null);
  const [finder, setFinder] = useState(false);
  const [phoneMode, setPhoneMode] = useState<PhoneMode>("browse");
  const [width, height] = useViewport();
  const size = useMemo(() => ({ w: width, h: height }), [width, height]);
  const [panel, setPanel] = useState(230);
  const foot = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);

  const rail = useRack();
  const display = shownDisplay(w.display, noStage);
  const at = Math.max(0, rail.findIndex((g) => g.id === w.focusId));
  const garment = rail[at];
  const item = garment && (w.tried[garment.id] ?? outfit.items.find((i) => i.garmentId === garment.id) ?? recall(garment, w.memory, byId));
  const tabs = WARDROBE_CATEGORIES.filter((c) => c.id !== "hoodie" || railFor(garments, "hoodie").length > 0);

  // The phone panel changes height with its content, and the mannequin has to stand clear of it.
  useEffect(() => {
    if (!phone || !foot.current) return;
    const el = foot.current, ro = new ResizeObserver(() => setPanel(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [phone]);
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

  const split = phone ? 0.46 : w.split;
  const insets = useMemo(() => phone
    ? { top: 104, right: 0, bottom: panel + 8, left: phoneMode === "fit" ? 0 : Math.round(size.w * split) }
    : { top: TOP, right: 0, bottom: 116, left: Math.round(size.w * split) }, [phone, phoneMode, panel, size.w, split]);
  useStageOverrides(useMemo(() => ({ insets }), [insets]));
  useEffect(() => {
    const scene = display !== "compact" && size.w > 0 && !(phone && phoneMode === "fit" && !w.inspecting);
    const full = w.inspecting;
    useStageView.setState({ clothes: scene ? { x: 0, y: phone ? 104 : TOP, width: full ? size.w : size.w * split, height: size.h - (phone ? 112 + panel : TOP + FOOT) } : null });
    return () => useStageView.setState({ clothes: null });
  }, [display, size, split, phone, phoneMode, panel, w.inspecting]);

  const go = (n: number) => { const g = rail[Math.min(rail.length - 1, Math.max(0, n))]; if (g) { w.setIndex(rail.indexOf(g)); w.focus(g.id); } };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || finder) return;
    if (e.key === "Escape") { if (w.inspecting) w.setInspecting(false); else closeWardrobe(); return; }
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: rail.length - 1 }[e.key];
    if (to !== undefined) { e.preventDefault(); go(to); }
  };

  const categories = (
    <nav aria-label="Category" className="flex gap-6 overflow-x-auto px-4 [scrollbar-width:none] md:gap-8 md:px-0">
      {tabs.map((c) => <button key={c.id} type="button" data-testid={`slot-${c.id}`} aria-pressed={w.rack !== "favorites" && w.category === c.id} onClick={() => openWardrobe(c.id)} className="btn text-muted aria-pressed:text-ink">{c.name}</button>)}
    </nav>
  );
  const history = (past.length > 0 || future.length > 0) && (
    <span className="flex">
      <button type="button" data-testid="undo" aria-label="Undo" disabled={!past.length} onClick={undo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="undo" /></button>
      <button type="button" data-testid="redo" aria-label="Redo" disabled={!future.length} onClick={redo} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="redo" /></button>
    </span>
  );
  const steps = rail.length > 1 && (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Previous piece" disabled={at === 0} onClick={() => go(at - 1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="back" /></button>
      <span className="measure text-small text-muted">{at + 1} / {rail.length}</span>
      <button type="button" aria-label="Next piece" disabled={at === rail.length - 1} onClick={() => go(at + 1)} className="grid size-11 place-items-center disabled:opacity-35"><Icon name="back" className="rotate-180" /></button>
    </div>
  );
  const displays = SCENE_DISPLAYS.length > 0 && !noStage && (
    <Pick label="Display" options={WARDROBE_DISPLAYS.filter((d) => d.id === "compact" || SCENE_DISPLAYS.includes(d.id))} value={display} onChange={w.setDisplay} />
  );
  const empty = <p className="max-w-xs text-ink-soft">{w.rack === "favorites" ? "No favorites yet. Mark a piece while you browse." : w.rack === "owned" ? "None of your own clothes here has a wearable match yet. Add pieces in your closet." : "No wearable pieces in this category yet."}</p>;
  const dragged = w.drag && byId[w.drag.garmentId];
  const carried = dragged && display === "compact" && w.drag && (
    <div aria-hidden className="pointer-events-none fixed left-0 top-0 z-notice" style={{ transform: `translate(${w.drag.x}px, ${w.drag.y}px) translate(-50%, -40%)` }}>
      <GarmentThumb garment={dragged} item={w.tried[dragged.id]} className="h-52 w-40" />
      <p className="pt-2 text-center text-small">{w.drag.over ? "Release to wear" : ""}</p>
    </div>
  );
  const rack = display !== "compact" && !(phone && phoneMode === "fit") && !w.inspecting && <RailButtons rail={rail} current={garment?.id} onFocus={(id) => go(rail.findIndex((g) => g.id === id))} />;
  const finderPanel = <Finder key={String(finder)} open={finder} onClose={() => setFinder(false)} />;
  // Trousers stand on the floor over shoes there, so the words leave the floor free.
  const stands = display === "float" && w.category === "bottom" && w.rack !== "favorites";
  const inspect = w.inspecting && (display === "compact" ? garment && item && <Inspect garment={garment} item={item} />
    : <div className="fixed inset-x-0 top-[calc(104px+var(--safe-top))] z-panel flex justify-center !pointer-events-none md:top-[72px]"><button type="button" data-testid="inspect-close" className="btn pointer-events-auto" onClick={() => w.setInspecting(false)}>Back to the rail</button></div>);

  if (phone) return (
    <div ref={root} role="region" aria-label="Wardrobe" tabIndex={-1} onKeyDown={onKeyDown} className="pointer-events-none outline-none [&>*]:pointer-events-auto">
      <header className="fixed inset-x-0 top-0 z-panel flex h-[calc(56px+var(--safe-top))] items-center px-1 pt-[var(--safe-top)]">
        <button type="button" data-testid="wardrobe-close" aria-label="Back to studio" onClick={closeWardrobe} className="grid size-11 place-items-center"><Icon name="back" /></button>
        <span className="flex-1" />{history}
        <button type="button" aria-label="Search" onClick={() => setFinder(true)} className="grid size-11 place-items-center"><Icon name="search" /></button>
        <button type="button" data-testid="save-outfit" className="btn px-3" onClick={() => void saveLook()}>Save</button>
      </header>
      <div className="fixed inset-x-0 top-[calc(56px+var(--safe-top))] z-panel flex gap-6 overflow-x-auto px-4 [scrollbar-width:none]">
        {(["browse", "fit"] as const).map((m) => <button key={m} type="button" aria-pressed={phoneMode === m} onClick={() => setPhoneMode(m)} className="btn min-w-11 !justify-start text-muted aria-pressed:text-ink">{m === "browse" ? "Browse" : "Fit"}</button>)}
        {garment && !noStage && <button type="button" aria-pressed={w.inspecting} onClick={() => { w.focus(garment.id); w.setInspecting(true); }} className="btn text-muted aria-pressed:text-ink">Inspect</button>}
        <span className="ml-auto" /><RackWords />
      </div>
      {!rail.length ? <div className="fixed left-4 top-40 z-chrome w-1/2">{empty}</div> : display === "compact" && phoneMode === "browse" && (
        <div className="fixed left-0 top-[calc(104px+var(--safe-top))] z-chrome w-[48%] overflow-y-auto px-4" style={{ bottom: panel + 8 }}><GarmentList layout="grid" rail={rail} worn={outfit.items} onFocus={(id) => go(rail.findIndex((g) => g.id === id))} /></div>
      )}
      <div ref={foot} className="fixed inset-x-0 bottom-0 z-panel bg-paper pb-[calc(12px+var(--safe-bottom))]">
        {phoneMode === "fit" && rail.length > 0 && <GarmentList layout="strip" rail={rail} worn={outfit.items} onFocus={(id) => go(rail.findIndex((g) => g.id === id))} />}
        {garment && item && <div className="max-h-[38dvh] overflow-y-auto px-4 pt-1"><Caption garment={garment} item={item} position={at + 1} total={rail.length} brief={phoneMode === "browse"} onChange={(p) => w.tryOn(garment.id, p)} />{phoneMode === "fit" && <WearActions garment={garment} layout="stack" />}</div>}
        {categories}
        {phoneMode === "browse" && garment && <div className="px-4 pt-1"><WearActions garment={garment} layout="wear" /></div>}
      </div>
      {rack}{carried}{finderPanel}{inspect}
    </div>
  );
  return (
    <div ref={root} role="region" aria-label="Wardrobe" tabIndex={-1} onKeyDown={onKeyDown} className="pointer-events-none outline-none [&>*]:pointer-events-auto">
      <header className="fixed inset-x-0 top-0 z-panel grid h-bar grid-cols-[1fr_auto_1fr] items-center px-gutter">
        <div className="flex items-center gap-7"><Wordmark height={16} title="FORME" /><button type="button" data-testid="wardrobe-close" className="btn" onClick={closeWardrobe}>Back to studio</button></div>
        {categories}
        <div className="flex items-center gap-6 justify-self-end">
          <button type="button" className="btn" onClick={() => setFinder(true)}>Search</button>
          <Pick label="Light" options={WARDROBE_LIGHTS} value={w.light} onChange={w.setLight} />
          {displays}
        </div>
      </header>
      <div className="fixed left-gutter z-panel" style={{ top: TOP }}><RackWords /></div>
      {!rail.length ? <div className="fixed left-gutter top-40 z-chrome">{empty}</div> : display === "compact" && (
        <div className="fixed left-0 z-chrome overflow-y-auto overscroll-contain px-gutter pb-8 pt-4" style={{ top: TOP + 44, bottom: FOOT + 16, width: `${split * 100 - 4}%` }}><GarmentList layout="grid" rail={rail} worn={outfit.items} onFocus={(id) => go(rail.findIndex((g) => g.id === id))} /></div>
      )}
      <SplitHandle />
      <div className={`fixed left-gutter z-panel max-h-[60vh] overflow-y-auto ${stands ? "" : "bottom-4"}`} style={stands ? { top: TOP + 52, width: 240 } : { width: `${split * 100 - 8}%` }}>{garment && item && <Caption key={garment.id} garment={garment} item={item} position={at + 1} total={rail.length} onChange={(p) => w.tryOn(garment.id, p)} />}</div>
      {display !== "compact" && <div className="fixed bottom-20 left-1/2 z-panel -translate-x-1/2">{steps}</div>}
      <div className="fixed bottom-4 right-gutter z-panel grid justify-items-end gap-1" style={{ maxWidth: `${(1 - split) * 100 + 4}%` }}>
        {garment && <WearActions garment={garment} />}
        <div className="flex items-center gap-5">{history}<button type="button" data-testid="save-outfit" className="btn" onClick={() => void saveLook()}>Save look</button></div>
      </div>
      {rack}{carried}{finderPanel}{inspect}
    </div>
  );
}

/** Moves the division between clothes and mannequin. The line only shows while it is used. */
function SplitHandle() {
  const { split, setSplit } = useWardrobe();
  return (
    <div role="separator" tabIndex={0} aria-label="Room for the clothes" aria-orientation="vertical" aria-valuemin={35} aria-valuemax={75} aria-valuenow={Math.round(split * 100)}
      className="group fixed bottom-60 top-24 z-panel w-6 -translate-x-1/2 cursor-col-resize touch-none" style={{ left: `${split * 100}%` }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setSplit(e.clientX / innerWidth); }} onDoubleClick={() => setSplit(0.58)}
      onKeyDown={(e) => { const by = { ArrowLeft: -0.02, ArrowRight: 0.02 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); setSplit(split + by); } }}>
      <span className="mx-auto block h-full w-px bg-line-strong opacity-0 transition-opacity dur-micro group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100" />
    </div>
  );
}
