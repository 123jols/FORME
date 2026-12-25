"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Icon, Wordmark } from "@/components/brand";
import { canPrepare, nounOf, stopPreparing, usePreparing, wearPiece } from "@/components/closet/photo-wear";
import { TestCloset } from "@/components/my-wardrobe/TestCloset";
import { stageControls } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { saveLook } from "@/components/studio/actions";
import { endFitCheck, startFitCheck, useFitCheck } from "@/components/studio/fit-check";
import { FitCheck } from "@/components/studio/FitCheck";
import { Dialog } from "@/components/ui/Dialog";
import { usePhone } from "@/components/ui/use-phone";
import type { RackPiece } from "@/contracts";
import { RACK_CATEGORIES } from "@/data/rack";
import { useOpened } from "@/motion/use-opening";
import { useCanUndo, useGarments, useHydrated, useRackPieces, useRackStore, useRackWorn, useRotation, useClosetSpace } from "@/state";
import { AddClothes } from "./AddClothes";
import { Arrivals } from "./Arrivals";
import { CategoryMenu } from "./CategoryMenu";
import { Details } from "./Details";
import { KeepLook } from "./KeepLook";
import { More } from "./More";
import { OutfitLine, useOutfits } from "./Outfits";
import { Panel } from "./Panel";
import { RackButtons } from "./RackButtons";
import { StyleMe } from "./StyleMe";
import { stopTaking, useTaking } from "./paste";
import { TakingPicture } from "./TakingPicture";
import { Uncover } from "./Uncover";
import { useRooms } from "./use-rooms";

type Size = "folded" | "normal" | "large";
const HEIGHT: Record<Size, string> = { folded: "h-0", normal: "h-[25dvh]", large: "h-[46dvh]" };

/** Choose, browse, wear. */
export function Rack() {
  const ready = useHydrated(), opened = useOpened();
  return <main aria-busy={!ready} className={`pointer-events-none transition-opacity duration-300 ${opened ? "" : "opacity-0"}`}>{ready ? <Screen /> : <h1 className="sr-only">FORME</h1>}</main>;
}

function Screen() {
  const phone = usePhone(), { status } = useGarments(), pieces = useRackPieces(), undoable = useCanUndo();
  const category = useRackStore((s) => s.category), front = useRackStore((s) => Math.round(s.index)), inspecting = useRackStore((s) => s.inspecting), samples = useRackStore((s) => s.samples);
  const { undo, select, setInspecting, setSamples } = useRackStore.getState();
  const [size, setSize] = useState<Size>("normal"), [sheet, setSheet] = useState<"add" | "style" | "test" | { save: string } | null>(null), [saving, setSaving] = useState(false);
  const rack = useRef<HTMLDivElement>(null), figure = useRef<HTMLDivElement>(null);
  const outfits = category === "outfits", { looks, extra } = useOutfits(outfits), at = useRotation((r) => Math.round(r.index)), look = outfits ? looks[at] : undefined;
  const { phase, foot } = useFitCheck(), checking = phase !== "off", taking = useTaking((t) => t.now);
  useRooms(rack, figure, {
    folded: (phone && size === "folded") || outfits || checking || !!taking, extra: checking ? undefined : extra,
    insets: checking ? (phone ? { top: 24, right: 0, bottom: foot + 8, left: 0 } : { top: 48, right: 344, bottom: 40, left: 0 }) : undefined,
  });
  useEffect(() => () => { endFitCheck(); useRackStore.getState().cancel(); }, []);

  // Messages stand just above the rack, whatever its height.
  useEffect(() => { document.documentElement.style.setProperty("--rack-room", outfits ? "8dvh" : { folded: "0px", normal: "25dvh", large: "46dvh" }[size]); }, [size, outfits]);
  const openTest = useCallback(() => setSheet("test"), []), openSave = useCallback((save: string) => setSheet({ save }), []);

  // The words belong to the piece that stands in front, whether it was pressed, swiped to or there from the start.
  const piece = pieces[front] ?? null, info = RACK_CATEGORIES.find((c) => c.id === category), empty = status === "ready" && (outfits ? !looks.length : !pieces.length);
  usePhotoShape(piece);
  // A pasted picture needs its place, also when the rack was folded away.
  if (taking && size === "folded") setSize("normal");
  const save = async () => {
    setSaving(true);
    try { const l = await saveLook(); toast(`${l.name} is in your lookbook`, { action: { label: "Fit Check", run: startFitCheck } }); } finally { setSaving(false); }
  };
  const openLook = () => { if (useRotation.getState().edit()) { useRackStore.getState().setCategory("all"); toast(`${look?.name} is on the mannequin`); } };

  const heading = <h1 className="text-small text-ink-soft md:text-body">What do you want to wear today?</h1>;
  const add = <button type="button" data-testid="rack-add" className="btn" onClick={() => setSheet("add")}>+ Add Clothes</button>;
  const style = <button type="button" data-testid="rack-style" className="btn" onClick={() => setSheet("style")}>Style Me</button>;
  const keep = <button type="button" data-testid="save-outfit" disabled={saving} className="btn" onClick={() => void save()}>{saving ? "Saving" : "Save Look"}</button>;
  const back = <button type="button" data-testid="undo" disabled={!undoable} className="btn disabled:opacity-35" onClick={undo}>Undo</button>;
  const more = <More onFitCheck={startFitCheck} onTest={() => setSheet("test")} />;
  const modes = <Modes />;
  const nothing = taking ? <TakingPicture taking={taking} onAgain={() => { stopTaking(); setSheet("add"); }} /> : empty && !(phone && size === "folded") && (
    <div data-testid="rack-empty" className="pointer-events-auto grid justify-items-center gap-1 text-center">
      <p className="text-ink-soft">{samples ? "No sample clothes here yet." : info?.empty}</p>
      {!samples && info?.add && <button type="button" data-testid="rack-add-first" className="btn btn-solid" onClick={() => setSheet("add")}>+ {info.add}</button>}
      {!samples && !outfits && category !== "favorites" && <button type="button" data-testid="rack-samples" className="btn text-muted" onClick={() => setSamples(true)}>Explore sample clothes</button>}
    </div>
  );
  const line = look ? (
    <div className="flex min-h-hit items-center gap-x-5"><span data-testid="rack-look" className="min-w-0 truncate">{look.name}</span><button type="button" data-testid="rack-wear-look" className="btn btn-solid" onClick={openLook}>Wear This</button></div>
  ) : taking ? <div className="min-h-hit" /> : samples ? <div className="flex min-h-hit items-center gap-x-5">{piece && <PieceLine piece={piece} onDetails={() => setInspecting(true)} />}<button type="button" data-testid="rack-own" className="btn shrink-0" onClick={() => setSamples(false)}>Back to mine</button></div>
    : piece ? <PieceLine piece={piece} onDetails={() => setInspecting(true)} /> : <div className="min-h-hit" />;

  return (
    <>
      {outfits && looks.length > 0 && !checking && <div className="pointer-events-auto"><OutfitLine count={looks.length} /></div>}
      {!outfits && !checking && !taking && <RackButtons pieces={pieces} current={piece?.id ?? null} onPick={select} />}
      <div inert={checking} className={`transition-opacity duration-300 ${checking ? "opacity-0" : "[&_button]:pointer-events-auto [&_a]:pointer-events-auto"}`}>
        {phone ? (
          <div className="fixed inset-x-0 top-0 flex flex-col pt-[var(--safe-top)]" style={{ bottom: "calc(48px + var(--safe-bottom))" }}>
            <header className="flex h-14 shrink-0 items-center justify-between px-4"><Wordmark height={14} title="FORME" />{modes}</header>
            <div ref={figure} className="relative min-h-0 flex-1">{!outfits && <Uncover className="!absolute right-4 top-0" />}</div>
            <div className="shrink-0 px-4">
              <div className="flex items-end justify-between">
                <div>{heading}<CategoryMenu /></div>
                <div className="flex items-center">
                  {back}<span className="w-4" />{more}
                  {!outfits && <span className="-mr-3 flex pl-1">
                    {size !== "large" && <button type="button" data-testid="rack-larger" aria-label={size === "folded" ? "Show the rack" : "Look closer at the rack"} className="grid h-11 w-9 place-items-center" onClick={() => setSize(size === "folded" ? "normal" : "large")}><Icon name="up" /></button>}
                    {size !== "folded" && <button type="button" data-testid="rack-smaller" aria-label={size === "large" ? "Make the rack smaller" : "Hide the rack"} className="grid h-11 w-9 place-items-center" onClick={() => setSize(size === "large" ? "normal" : "folded")}><Icon name="down" /></button>}
                  </span>}
                </div>
              </div>
            </div>
            <div ref={rack} className={`grid shrink-0 place-items-center ${outfits ? "h-[8dvh]" : HEIGHT[size]}`}>{nothing}</div>
            <div className="shrink-0 px-4">{line}</div>
            <div className="flex shrink-0 items-center justify-between px-4 pb-1">{add}{style}{keep}</div>
          </div>
        ) : (
          <>
            <div className="fixed left-gutter top-[96px]">{heading}<CategoryMenu /></div>
            <div ref={rack} className="fixed bottom-[128px] left-0 top-[176px] grid w-[56vw] place-items-center">{nothing}</div>
            <div ref={figure} className="fixed bottom-[96px] right-0 top-[72px]" style={{ left: outfits ? 0 : "56vw" }} />
            <div className="fixed right-gutter top-[92px] grid justify-items-end">{modes}{!outfits && <Uncover />}</div>
            <div className="fixed bottom-[72px] left-gutter flex max-w-[54vw] items-center">{line}</div>
            <div className="fixed bottom-3 left-gutter">{add}</div>
            <div className="fixed bottom-3 left-1/2 flex -translate-x-1/2 gap-x-7">{back}{style}{keep}{more}</div>
            <div className="fixed bottom-3 right-gutter flex gap-x-7 text-muted"><button type="button" data-testid="rack-turn" className="btn" onClick={() => stageControls()?.rotateBy(Math.PI / 4, true)}>Turn</button><button type="button" data-testid="view-front" className="btn" onClick={() => stageControls()?.setView("front", true)}>Front</button></div>
          </>
        )}
      </div>
      {checking && <div className="[&_aside]:pointer-events-auto"><FitCheck /></div>}
      <Panel open={sheet === "add"} onClose={() => setSheet(null)} title="Add Clothes"><AddClothes onDone={() => setSheet(null)} /></Panel>
      <Panel open={sheet === "style"} onClose={() => setSheet(null)} title="Style Me" side="middle"><StyleMe /></Panel>
      <Dialog open={sheet === "test"} onClose={() => setSheet(null)} title="Test clothes"><TestCloset onDone={() => setSheet(null)} /></Dialog>
      <Dialog open={typeof sheet === "object" && !!sheet} onClose={() => setSheet(null)} title="Save these pieces">{typeof sheet === "object" && sheet && <KeepLook lookId={sheet.save} onDone={() => setSheet(null)} />}</Dialog>
      <Suspense fallback={null}><Arrivals onTest={openTest} onSave={openSave} /></Suspense>
      <Dialog open={inspecting && !!piece} onClose={() => setInspecting(false)} title={piece?.name ?? ""}>{piece && <Details key={piece.id} piece={piece} onClose={() => setInspecting(false)} />}</Dialog>
    </>
  );
}

/** The person's own photo needs a try-on service. None is connected, and the switch says so instead of pretending. */
function Modes() {
  const word = "btn text-muted aria-pressed:text-ink";
  return (
    <div role="group" aria-label="Shown on" className="flex items-center gap-x-3">
      <button type="button" data-testid="mode-me" aria-pressed={false} className={word} onClick={() => toast("On Me needs a try-on service, and none is connected yet.")}>On Me</button>
      <span aria-hidden className="h-3 w-px bg-line-strong" />
      <button type="button" data-testid="mode-mannequin" aria-pressed className={word}>Mannequin</button>
    </div>
  );
}

function PieceLine({ piece, onDetails }: { piece: RackPiece; onDetails(): void }) {
  const worn = useRackWorn().has(piece.id), trying = useRackStore((s) => s.seen !== null), preparing = usePreparing((s) => s.items[piece.id]), c = piece.thing;
  const { wear, saveTry } = useRackStore.getState();
  const note = preparing?.step === "working" ? null : preparing?.step === "stuck" ? (preparing.why === "unsure" ? "The shape is not clear" : "No shape could be made from this photo") : !piece.item && !(c && canPrepare(c)) ? "No 3D shape yet" : piece.unsaved ? "Not saved" : piece.wanted ? "Not yours yet" : piece.inWash ? "In the wash" : piece.sample ? "Sample" : piece.test ? "Test piece" : null;
  return (
    <div className="flex min-h-hit w-full min-w-0 items-center gap-x-5">
      <span className="grid min-w-0"><span data-testid="rack-name" className="truncate">{piece.name}</span>
        {preparing?.step === "working" ? <span role="status" data-testid="wear-preparing" className="truncate text-small text-muted">Preparing your {c ? nounOf(c) : "piece"}</span> : note && <span data-testid="rack-note" className="truncate text-small text-muted">{note}</span>}</span>
      <span className="ml-auto flex shrink-0 items-center gap-x-4 md:ml-0 md:gap-x-5">
        {preparing?.step === "working" && <button type="button" className="btn text-muted" onClick={() => stopPreparing(piece.id)}>Stop</button>}
        {piece.item && (!worn || trying) && <button type="button" data-testid="rack-wear" className="btn btn-solid max-md:min-w-0 max-md:px-4" onClick={() => { if (wear(piece.id)) toast(`${piece.name} is on the mannequin`); }}>Wear This</button>}
        {piece.unsaved && <button type="button" data-testid="rack-save-piece" className="btn" onClick={() => { saveTry(piece.id); toast(`${piece.name} is on your rack`); }}>Save to Rack</button>}
        {c && !piece.unsaved && <button type="button" data-testid="rack-favorite" aria-label="Favorite" aria-pressed={c.favorite} className="grid size-11 place-items-center text-muted aria-pressed:text-ink [&[aria-pressed=true]_svg]:fill-current" onClick={() => useClosetSpace.getState().toggleFavorite(c.id)}><Icon name="heart" /></button>}
        {c && <button type="button" data-testid="rack-details" className="btn" onClick={onDetails}>{preparing?.step === "stuck" ? "Correct the shape" : "Details"}</button>}
      </span>
    </div>
  );
}

/** The first time a piece with only a photo comes forward, its shape is made. Nothing waits for it. */
function usePhotoShape(piece: RackPiece | null) {
  const c = piece?.thing, wants = !!c && !c.photoMarks?.front && !c.garmentId && canPrepare(c), id = c?.id;
  useEffect(() => {
    if (!wants || !id || usePreparing.getState().items[id]) return;
    // By the time it is ready the person may be looking at something else; then it only waits on the rack.
    wearPiece(id, { again: true, put: (x) => useRackStore.getState().selectedId !== x || useRackStore.getState().select(x), onWorn: () => {} });
  }, [wants, id]);
}
