"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Wordmark } from "@/components/brand";
import { LookPicture } from "@/components/lookbook/LookPicture";
import { AddClothes } from "@/components/rack/AddClothes";
import { Panel } from "@/components/rack/Panel";
import { stageControls, useStageOverrides, type StageOverrides } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import { aimRack } from "@/components/studio/to-rack";
import { PieceImage } from "@/components/ui/PieceImage";
import { usePhone } from "@/components/ui/use-phone";
import type { ClosetItem, GarmentDef, Outfit, SavedLook } from "@/contracts";
import { hsl } from "@/lib/color";
import { localDay } from "@/lib/id";
import { isHidden } from "@/lib/owned";
import { useOpened } from "@/motion/use-opening";
import { samplePieceId } from "@/lib/rack";
import { rackCategoryOf, rackPieces, useGarments, useHydrated, useLibrary, useRackStore, useStudio, wearable } from "@/state";
import { greeting, listed, weatherLine } from "./day";
import { HeroPad } from "./HeroPad";
import { sameItems, useName, useToday } from "./use-today";

/** Height below the first screen of a phone that already shows: the quick actions. */
const PEEK = 56, NAV = 48;
type Showing = "today" | "now";
const hexOf = (g: GarmentDef) => (g.colors.find((c) => c.id === g.defaultColor) ?? g.colors[0])?.hex ?? "#ffffff";
const SAMPLE_KINDS = ["top", "outerwear", "bottom", "shoes", "accessory"] as const;
/** The sample rack with this piece in front. Nothing is put on. */
function showSample(g: GarmentDef) {
  const rack = useRackStore.getState();
  rack.setCategory(rackCategoryOf(g)); rack.setSamples(true); rack.setIndex(rackPieces().findIndex((p) => p.id === samplePieceId(g.id)));
}

export function Home() {
  const ready = useHydrated(), opened = useOpened();
  return (
    <main aria-busy={!ready} className={`pointer-events-none transition-opacity duration-300 ${opened ? "" : "opacity-0"}`}>
      {ready ? <Screen /> : <h1 className="sr-only">FORME</h1>}
      <Suspense fallback={null}><OldLinks /></Suspense>
    </main>
  );
}

/** The wardrobe used to live here, so saved links with a request go on to it. */
function OldLinks() {
  const params = useSearchParams(), router = useRouter(), text = params.toString(), old = ["save", "test", "looks", "wardrobe", "rack"].some((k) => params.has(k));
  useEffect(() => { if (old) router.replace(`/wardrobe?${text}`); }, [old, text, router]);
  return null;
}

function Screen() {
  const phone = usePhone(), router = useRouter(), { byId, garments } = useGarments(), { closet, looks } = useLibrary(), { outfit, source, body } = useStudio();
  const { ideas, planned, weather } = useToday(), name = useName();
  const [chosen, setChosen] = useState<Showing | null>(null), [at, setAt] = useState(0), [adding, setAdding] = useState(false), [now] = useState(() => new Date());
  useLayoutEffect(() => () => setAdding(false), []);
  // Home is always seen from the front, however the studio left the mannequin.
  useEffect(() => { stageControls()?.setView("front", true); }, []);

  const recent = useMemo(() => closet.filter((c) => !isHidden(c)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8), [closet]);
  const saved = useMemo(() => [...looks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8), [looks]);
  const fresh = !recent.length && !saved.length, starter = source?.kind === "starter";
  // Somebody without clothes can still try FORME's own: one of every kind that is not on the mannequin already.
  const samples = useMemo(() => (fresh ? SAMPLE_KINDS.flatMap((slot) => garments.find((g) => g.slot === slot && wearable(g) && g.thumb && hsl(hexOf(g)).l < 0.86 && !g.id.startsWith("photo") && !outfit.items.some((i) => i.garmentId === g.id)) ?? []) : []), [fresh, garments, outfit.items]);

  // Clothes put on today stay in view. Otherwise the page opens with an idea for the day.
  const idea = ideas[at % Math.max(1, ideas.length)], same = !!idea && sameItems(idea.items, outfit.items);
  const showing: Showing = !idea || same ? "now" : chosen ?? (localDay(new Date(outfit.updatedAt)) === localDay(now) ? "now" : "today"), today = showing === "today" ? idea : undefined;
  useStageOverrides(useMemo<StageOverrides>(() => ({
    insets: phone ? { top: 104, right: 0, bottom: NAV + PEEK + 116, left: 0 } : { top: 76, right: Math.round(innerWidth * 0.26), bottom: 28, left: Math.round(innerWidth * 0.3) },
    ...(today ? { figures: [{ id: "main", items: today.items, pose: outfit.pose, measurements: body.measurements, model: body.model, finish: body.finish }] } : {}),
  }), [phone, today, outfit.pose, body]));

  const toRack = (id: string) => { aimRack({ garmentId: id }); router.push("/wardrobe"); };
  const wear = () => { if (!today) return; today.wear(); setChosen("now"); toast("It is on the mannequin", { action: { label: "Undo", run: () => { useStudio.getState().undo(); setChosen(null); } } }); };
  const open = (l: Outfit | SavedLook) => { useStudio.getState().load(l); setChosen("now"); scrollTo({ top: 0, behavior: "smooth" }); };

  const hello = (
    <div>
      <h1 className="font-display text-title md:text-display">{greeting(now.getHours())}{name && <>, <span className="break-words">{name}</span></>}</h1>
      <p className="pt-1 text-small text-ink-soft md:pt-4">{weather.data ? weatherLine(weather.data) : now.toLocaleDateString("en", { weekday: "long", day: "numeric", month: "long" })}</p>
    </div>
  );
  const word = "btn text-muted aria-pressed:text-ink";
  const outfitWords = (
    <section aria-label={today ? "Today's outfit" : "On the mannequin"} data-testid="home-outfit" data-showing={showing} className="grid min-w-0">
      {idea && !same && (
        <div role="group" aria-label="Shown" className="flex gap-x-5">
          <button type="button" data-testid="home-today" aria-pressed={!!today} className={word} onClick={() => setChosen("today")}>{planned ? "Planned for today" : "For today"}</button>
          <button type="button" data-testid="home-now" aria-pressed={!today} className={word} onClick={() => setChosen("now")}>What I have on</button>
        </div>
      )}
      <h2 className="truncate text-lead md:whitespace-normal md:font-display md:text-title">{today ? today.title : outfit.name}</h2>
      <p className="line-clamp-1 text-small text-ink-soft md:line-clamp-3 md:pt-1">{fresh ? (starter ? "A look by FORME. Yours start with a photo." : "Your own looks start with a photo.") : today ? today.pieces : listed(outfit.items.flatMap((i) => closet.find((c) => c.id === i.closetItemId)?.name ?? byId[i.garmentId]?.name ?? [])) || "Nothing on yet"}</p>
      <div className="flex items-center gap-x-6 pt-2 md:pt-4">
        {today ? <button type="button" data-testid="home-wear" className="btn btn-solid" onClick={wear}>Wear this</button>
          : fresh ? <button type="button" data-testid="home-add-first" className="btn btn-solid" onClick={() => setAdding(true)}>Add your first piece</button>
            : <Link href="/studio" data-testid="home-continue" className="btn btn-solid">Continue styling</Link>}
        {today && ideas.length > 1 && <button type="button" data-testid="home-another" className="btn" onClick={() => setAt(at + 1)}>Another idea</button>}
      </div>
    </section>
  );
  const actions = (
    <nav aria-label="Quick actions" className="flex justify-between gap-x-7 md:justify-start">
      {!fresh && <button type="button" data-testid="home-add" className="btn" onClick={() => setAdding(true)}>+ Add Clothes</button>}
      <Link href="/wardrobe" data-testid="home-wardrobe" className="btn">Open Wardrobe</Link>
      <Link href="/studio" data-testid="home-studio" className="btn">Style in Studio</Link>
    </nav>
  );
  const shelf = (
    <>
      {recent.length > 0 && <Shelf title="Recently added" href="/wardrobe" more="All clothes"><ul className={ROW}>{(phone ? recent : recent.slice(0, 3)).map((c) => <Piece key={c.id} id={c.id} name={c.name} item={c} onOpen={() => { useRackStore.getState().lead(c.id); router.push("/wardrobe"); }} />)}</ul></Shelf>}
      {saved.length > 0 && <Shelf title="Saved looks" href="/lookbook" more="Lookbook"><Looks looks={phone ? saved : saved.slice(0, 3)} onOpen={open} /></Shelf>}
      {samples.length > 0 && <Shelf title="Try FORME's sample clothes"><ul className={ROW}>{samples.slice(0, phone ? 5 : 3).map((g) => (
        <Piece key={g.id} id={g.id} name={g.name} item={{ name: g.name, garmentId: g.id, colors: [hexOf(g)] }} onOpen={() => { showSample(g); router.push("/wardrobe"); }} />
      ))}</ul></Shelf>}
    </>
  );
  const sheet = <Panel open={adding} onClose={() => setAdding(false)} title="Add Clothes"><AddClothes onDone={() => { setAdding(false); router.push("/wardrobe"); }} /></Panel>;

  if (phone) return (
    <>
      <div className="relative" style={{ height: `calc(100dvh - ${NAV + PEEK}px - var(--safe-bottom))` }}>
        <HeroPad onPiece={toRack} />
        <header className="absolute inset-x-0 top-0 px-4 pt-[calc(16px+var(--safe-top))]"><Wordmark height={14} title="FORME" /><div className="pt-3.5">{hello}</div></header>
        <div className="absolute inset-x-0 bottom-0 px-4 pb-2 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">{outfitWords}</div>
      </div>
      <div className="pointer-events-auto relative z-chrome grid gap-9 bg-raised px-4 pb-[calc(88px+var(--safe-bottom))] pt-1.5">{actions}{shelf}</div>
      {sheet}
    </>
  );
  return (
    <div className="[&_a]:pointer-events-auto [&_button]:pointer-events-auto">
      <div className="fixed left-gutter top-[108px] w-[30vw]">{hello}</div>
      <div className="fixed bottom-[88px] left-gutter w-[26vw]">{outfitWords}</div>
      <div className="fixed bottom-3 left-gutter">{actions}</div>
      <div className="fixed right-gutter top-[108px] grid w-[22vw] max-w-[340px] gap-10">{shelf}</div>
      {sheet}
    </div>
  );
}

function Shelf({ title, href, more, children }: { title: string; href?: string; more?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid min-w-0">
      <div className="flex min-h-hit items-center justify-between"><h2 className="text-small text-muted">{title}</h2>{href && <Link href={href} className="btn">{more}</Link>}</div>
      {children}
    </section>
  );
}
const ROW = "-mx-4 flex gap-x-5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:gap-x-4 md:overflow-visible md:px-0";
function Piece({ id, name, item, onOpen }: { id: string; name: string; item: Pick<ClosetItem, "image" | "garmentId" | "colors" | "name">; onOpen(): void }) {
  return (
    <li className="w-28 shrink-0 md:w-auto"><button type="button" data-testid={`home-piece-${id}`} className="grid w-full gap-2 text-left underline-offset-4 hover:underline" onClick={onOpen}>
      <PieceImage item={item} className="h-32 w-full md:h-[clamp(88px,15dvh,140px)]" /><span className="line-clamp-2 text-small">{name}</span></button></li>
  );
}
function Looks({ looks, onOpen }: { looks: (Outfit | SavedLook)[]; onOpen(l: Outfit | SavedLook): void }) {
  return (
    <ul className={ROW}>{looks.map((l) => (
      <li key={l.id} className="w-28 shrink-0 md:w-auto"><button type="button" data-testid={`home-look-${l.id}`} className="grid w-full gap-2 text-left underline-offset-4 hover:underline" onClick={() => onOpen(l)}>
        <LookPicture look={l} sizes="120px" className="h-40 w-full md:h-[clamp(110px,18dvh,170px)]" /><span className="truncate text-small">{l.name}</span></button></li>
    ))}</ul>
  );
}
