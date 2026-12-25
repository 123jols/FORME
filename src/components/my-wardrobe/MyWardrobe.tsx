"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ItemDetail } from "@/components/closet/ItemDetail";
import { KEPT, keep, type Kept } from "@/components/closet/kept";
import { useStageOverrides, useStageView } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { saveLook } from "@/components/studio/actions";
import { Dialog } from "@/components/ui/Dialog";
import { Pick } from "@/components/ui/Pick";
import { usePhone } from "@/components/ui/use-phone";
import { useViewport } from "@/components/ui/use-viewport";
import { isOwned } from "@/lib/owned";
import { searchCloset } from "@/lib/closet-search";
import { shuffleOwned } from "@/lib/today";
import { useClosetSpace, useGarments, useHydrated, useLaundryDue, useLibrary, useStudio } from "@/state";
import { useStageMode } from "@/three/stage/use-mode";
import { AddToWardrobe } from "./AddToWardrobe";
import { Arrange } from "./Arrange";
import { Carried } from "./Carried";
import { ItemViews } from "./ItemViews";
import { NewUnit } from "./NewUnit";
import { OwnedPiece } from "./OwnedPiece";
import { PhoneWardrobe } from "./PhoneWardrobe";
import { SaveFit } from "./SaveFit";
import { SaveRoute } from "./SaveRoute";
import { SCENE_READY } from "./scene";
import { SceneButtons } from "./SceneButtons";
import { Statistics } from "./Statistics";
import { TestCloset } from "./TestCloset";
import { Today } from "./Today";
import { Units } from "./Units";
import { HistoryButtons, Wearing } from "./Wearing";

export type Panel = "add" | "unit" | "arrange" | "today" | "numbers" | "save" | "test" | null;
/** Left column with the furniture's names, or the wide list; right column with the outfit or one piece. */
const SLIM = 236, WIDE = 0.44, RIGHT = 280;

/** The person's real closet, with the mannequin beside it. */
export function MyWardrobe() {
  return useHydrated() ? <Room /> : <main aria-busy="true"><h1 className="sr-only">My Wardrobe</h1></main>;
}

function Room() {
  const router = useRouter(), phone = usePhone(), [width, height] = useViewport();
  const s = useClosetSpace(), closet = useLibrary((x) => x.closet), looks = useLibrary((x) => x.looks), wears = useLibrary((x) => x.wears);
  const { byId } = useGarments(), due = useLaundryDue();
  const noStage = useStageView((x) => x.error !== null);
  const [asList, setAsList] = useState(false), scene = SCENE_READY && !noStage && !asList;
  const [panel, setPanel] = useState<Panel>(null), [addTo, setAddTo] = useState<string | undefined>();
  const [saving, setSaving] = useState("");
  const askSave = useCallback((lookId: string) => { setSaving(lookId); setPanel("save"); }, []);
  const askTest = useCallback(() => setPanel("test"), []);
  const endSave = () => { setPanel(null); router.replace("/wardrobe", { scroll: false }); };
  const [query, setQuery] = useState(""), [show, setShow] = useState<Kept>("all"), [foot, setFoot] = useState(300);
  useLayoutEffect(() => () => setPanel(null), []);
  useEffect(() => { useClosetSpace.getState().enter(); return () => useClosetSpace.getState().leave(); }, []);

  const left = scene ? SLIM : Math.round(width * WIDE);
  useStageOverrides(useMemo(() => ({ insets: phone ? { top: 104, right: 0, bottom: foot + 8, left: 0 } : { top: 72, right: RIGHT + 32, bottom: 72, left: scene ? SLIM : left } }), [phone, foot, left, scene]));
  useEffect(() => {
    if (!scene || !width) return;
    useStageMode.setState({ mode: "closet" });
    useStageView.setState({ clothes: phone ? { x: 0, y: 104, width, height: height - 112 - foot } : { x: SLIM + 32, y: 72, width: width - SLIM - RIGHT - 96, height: height - 144 } });
    return () => { useStageView.setState({ clothes: null }); useStageMode.setState({ mode: "rail" }); };
  }, [scene, phone, width, height, foot]);

  const item = closet.find((c) => c.id === s.focusItemId), kept = useMemo(() => keep(closet, show), [closet, show]);
  const found = useMemo(() => (query.trim() ? searchCloset(query, { closet: kept, looks, wears }) : show === "all" ? null : { about: "items" as const, items: kept, looks: [], understood: [] }), [query, kept, show, looks, wears]);
  const add = (unitId?: string) => { setAddTo(unitId); setPanel("add"); };
  const overview = () => { setQuery(""); setShow("all"); s.focus(null); s.setOpen(null); };
  const surprise = () => { const next = shuffleOwned(useStudio.getState().outfit.items, closet, byId); if (next) useStudio.getState().applyItems(next); else toast("This needs a clean top, bottom and pair of shoes of yours that the mannequin can wear."); };
  const filter = closet.some((c) => !isOwned(c) || c.favorite || c.product) && <Pick<Kept> label="Show" options={KEPT} value={show} onChange={setShow} />;
  const search = <div className="flex items-end gap-4"><input type="search" data-testid="wardrobe-search" aria-label="Search your wardrobe" placeholder="Search" className="field w-full min-w-0" value={query} onChange={(e) => setQuery(e.target.value)} />{filter}</div>;
  const results = found && (
    <div aria-live="polite">
      <p className="py-3 text-small text-muted">{found.understood.length ? found.understood.join(", ") : `${found.about === "looks" ? found.looks.length : found.items.length} found`}</p>
      {found.about === "looks" ? <ul>{found.looks.map((l) => <li key={l.id} className="rule-b"><button type="button" className="min-h-12 w-full text-left underline-offset-4 hover:underline" onClick={() => useStudio.getState().load(l)}>{l.name}</button></li>)}</ul>
        : <ul className={phone ? "flex snap-x overflow-x-auto [scrollbar-width:none]" : scene ? "" : "grid grid-cols-2 gap-x-6 gap-y-8 xl:grid-cols-3"}>{found.items.map((c) => <OwnedPiece key={c.id} item={c} layout={phone ? "strip" : scene ? "line" : "picture"} whereabouts />)}</ul>}
      {!found.items.length && !found.looks.length && <p className="text-small text-ink-soft">{query.trim() ? "Nothing of yours fits these words." : "Nothing here yet."}</p>}
    </div>
  );
  const sheet = item && (
    <section key={item.id} data-testid="item-sheet" aria-label={item.name} className="grid content-start gap-4">
      <div className="flex items-start justify-between gap-4"><h2 className="font-display text-title">{item.name}</h2><button type="button" className="btn shrink-0" onClick={() => s.focus(null)}>Close</button></div>
      <ItemViews item={item} scene={scene} />
      <ItemDetail item={item} onClose={() => s.focus(null)} onWear={() => s.setView("mannequin")} />
    </section>
  );
  const reminder = due.length > 0 && <p role="status" className="text-small text-ink-soft">{due.length === 1 ? `${due[0].name} has` : `${due.length} pieces have`} waited in the basket for a while.</p>;
  // Up close the furniture runs to the edges of the window. The studio's white light then lies under the words.
  const near = scene && (!!s.openUnitId || !!item), wash = (place: string, to: string, size: string) => (
    <div aria-hidden className={`!pointer-events-none fixed z-stage transition-opacity duration-500 ${place} ${near ? "" : "opacity-0"}`} style={{ background: `linear-gradient(${to}, var(--ground) 0, var(--ground) 62%, transparent)`, ...(to === "to bottom" || to === "to top" ? { height: size } : { width: size }) }} />
  );
  const light = scene && (phone ? wash("inset-x-0 top-0", "to bottom", "132px") : <>
    {wash("inset-y-0 left-0", "to right", `${SLIM + 150}px`)}{wash("inset-y-0 right-0", "to left", `${RIGHT + 150}px`)}
    {wash("inset-x-0 top-0", "to bottom", "96px")}{wash("inset-x-0 bottom-0", "to top", "104px")}
  </>);
  const dialogs = (
    <>
      <Dialog open={panel === "add"} onClose={() => setPanel(null)} title="Add to wardrobe"><AddToWardrobe unitId={addTo} onDone={() => { setQuery(""); setPanel(null); }} /></Dialog>
      <Suspense><SaveRoute onOpen={askSave} onTest={askTest} /></Suspense>
      <Dialog open={panel === "save"} onClose={endSave} title="Save fit to my wardrobe"><SaveFit key={saving} lookId={saving} onDone={(unitId) => { setQuery(""); s.focus(null); s.setOpen(unitId); endSave(); }} /></Dialog>
      <Dialog open={panel === "test"} onClose={endSave} title="Test closet"><TestCloset onDone={() => { overview(); endSave(); }} /></Dialog>
      <Dialog open={panel === "unit"} onClose={() => setPanel(null)} title="New furniture"><NewUnit onDone={() => setPanel(null)} /></Dialog>
      <Dialog open={panel === "arrange"} onClose={() => setPanel(null)} title="Arrange"><Arrange onTest={askTest} /></Dialog>
      <Dialog open={panel === "numbers"} onClose={() => setPanel(null)} title="Your wardrobe"><Statistics onOpen={() => setPanel(null)} /></Dialog>
      <Dialog open={panel === "today"} onClose={() => setPanel(null)} title="What should I wear today?" closeId="today-close"><Today onDone={() => { s.focus(null); setPanel(null); }} /></Dialog>
      {scene && <SceneButtons unitId={item ? null : s.openUnitId} onAdd={add} />}
      <Carried />
    </>
  );
  const keys = (e: React.KeyboardEvent) => { if (e.key !== "Escape" || panel) return; if (s.drag) s.cancelDrag(); else if (item) s.focus(null); else if (s.openUnitId) s.setOpen(null); };
  const shared = { search, results, sheet, reminder, add, overview, surprise, setPanel, asList: scene ? false : true, toggleList: SCENE_READY && !noStage ? () => setAsList(!asList) : null };

  return (
    <main className="pointer-events-none [&>*]:pointer-events-auto" onKeyDown={keys}>
      <div role="region" aria-label="My Wardrobe" className="!pointer-events-none [&>*]:pointer-events-auto">
        {light}
        {phone ? <PhoneWardrobe {...shared} onHeight={setFoot} /> : <>
          <div className="fixed bottom-[88px] left-gutter top-[104px] z-chrome flex flex-col" style={{ width: scene ? SLIM : left - 32 }}>
            <h1><button type="button" data-testid="wardrobe-overview" title="Close everything" onClick={overview} className="font-display text-title">My Wardrobe</button></h1>
            <div className="pb-3">{search}</div>
            {reminder}
            <div className="-mr-3 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-3">
              {results ?? <>{!closet.length && <p className={`py-4 text-ink-soft ${scene ? "max-w-[200px]" : "max-w-sm text-lead"}`}>Your own clothes go in here. Start with the shirt you wear most, or <button type="button" className="underline underline-offset-4" onClick={askTest}>try it with test pieces</button>.</p>}<Units pictures={!scene} onAdd={add} /></>}
              {!found && <button type="button" data-testid="unit-add" className="btn text-muted" onClick={() => setPanel("unit")}>Add furniture</button>}
            </div>
          </div>
          <div className="fixed bottom-5 left-gutter z-panel"><button type="button" data-testid="wardrobe-add" className="btn btn-solid" onClick={() => add(s.openUnitId ?? undefined)}>Add to wardrobe</button></div>
          <div role="toolbar" aria-label="Wardrobe" className="fixed bottom-2.5 z-chrome flex justify-center gap-6 whitespace-nowrap" style={{ left: scene ? SLIM : left, right: RIGHT + 40 }}>
            <Words {...shared} />
          </div>
          <aside aria-label={item ? "Piece" : "Outfit"} className="fixed bottom-[104px] right-gutter top-[104px] z-chrome flex flex-col justify-between gap-5 border-l border-line pl-7" style={{ width: RIGHT }}>
            <div className="-mr-2 min-h-0 overflow-y-auto pr-2">{sheet ?? <Wearing />}</div>
            {!item && <div className="flex flex-wrap items-center gap-x-5"><button type="button" data-testid="save-outfit" className="btn" onClick={() => void saveLook()}>Save outfit</button><button type="button" className="btn" onClick={surprise}>Surprise me</button><button type="button" className="btn" onClick={() => router.push("/compare")}>Compare</button><HistoryButtons /></div>}
          </aside>
        </>}
        {dialogs}
      </div>
    </main>
  );
}

/** The quiet words along the bottom. */
export function Words({ setPanel, asList, toggleList }: { setPanel(p: Panel): void; asList: boolean; toggleList: (() => void) | null }) {
  return (
    <>
      <button type="button" data-testid="open-today" className="btn" onClick={() => setPanel("today")}>What should I wear today?</button>
      <button type="button" data-testid="open-arrange" className="btn" onClick={() => setPanel("arrange")}>Arrange</button>
      <button type="button" className="btn" onClick={() => setPanel("numbers")}>In numbers</button>
      {toggleList && <button type="button" data-testid="wardrobe-list" className="btn" onClick={toggleList}>{asList ? "Show furniture" : "Show as list"}</button>}
      <Link href="/?wardrobe=top" className="btn">FORME rail</Link>
    </>
  );
}
