"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { closetTotals } from "@/lib/budget";
import { formatPHP } from "@/lib/units";
import { PieceImage } from "@/components/ui/PieceImage";
import { Pick } from "@/components/ui/Pick";
import { isOwned } from "@/lib/owned";
import { useHydrated, useLibrary } from "@/state";
import { ClosetForm } from "./ClosetForm";
import { applyFilters, type Filters } from "./filter";
import { FilterBar } from "./FilterBar";
import { ItemDetail } from "./ItemDetail";
import { ColorView, EditorialView, ListView, RackView } from "./views";
import { KEPT, keep, type Kept } from "./kept";
import { WearAgain } from "./WearAgain";

const VIEWS = [{ id: "editorial", name: "Pages" }, { id: "rack", name: "Rack" }, { id: "list", name: "List" }, { id: "color", name: "Color" }, { id: "outfits", name: "Outfits" }] as const;
type View = (typeof VIEWS)[number]["id"];

export function Closet() {
  const ready = useHydrated(), router = useRouter();
  const closet = useLibrary((s) => s.closet);
  const [view, setView] = useState<View>("editorial");
  const [filters, setFilters] = useState<Filters>({});
  const [show, setShow] = useState<Kept>("owned");
  const [open, setOpen] = useState<string | null>(null);
  useLayoutEffect(() => () => setOpen(null), []);
  const items = useMemo(() => applyFilters(keep(closet, show), filters), [closet, show, filters]);
  // The empty case is what the server prerenders, where reading the clock is not allowed.
  const mine = useMemo(() => closet.filter(isOwned), [closet]);
  const totals = useMemo(() => (mine.length ? closetTotals(mine) : null), [mine]);
  const item = closet.find((c) => c.id === open);
  const Shown = view === "rack" ? RackView : view === "list" ? ListView : view === "color" ? ColorView : EditorialView;

  return (
    <main className="min-h-dvh px-gutter pb-32 pt-[calc(24px+var(--safe-top))] md:pt-28">
      <header className="grid grid-cols-[1fr_auto] items-start gap-x-6 pb-8 md:grid-cols-[1fr_auto_auto] md:items-end">
        <h1 className="font-display text-title">Closet</h1>
        <div className="flex flex-wrap gap-x-6 max-md:order-last max-md:col-span-2 md:row-span-2">{closet.length > 0 && <Link href="/pack" className="btn">Pack my bag</Link>}<Link href="/wishlist" className="btn">Wishlist</Link><Link href="/wardrobe" className="btn">Open the wardrobe</Link></div>
        {closet.length > 0 && <p className="col-span-2 text-small text-muted md:col-span-1">{mine.length} owned {mine.length === 1 ? "piece" : "pieces"}{!!totals?.priced && `, ${formatPHP(totals.spent)} spent on ${totals.priced} with a price`}</p>}
        <button type="button" disabled={!ready} data-testid="closet-add" className="btn btn-solid col-span-2 mt-4 md:col-span-1 md:col-start-3 md:row-span-2 md:row-start-1 md:mt-0" onClick={() => setOpen("new")}>Add a piece</button>
      </header>
      {!ready ? <p role="status" className="text-small text-muted">Opening your closet</p> : closet.length === 0 ? (
        <p className="max-w-sm pt-16 text-lead text-ink-soft">Nothing hangs here yet. Start with the piece you wear most.</p>
      ) : (
        <>
          <div role="group" aria-label="View" className="flex gap-x-6 overflow-x-auto [scrollbar-width:none]">
            {VIEWS.map((v) => <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)} className="btn text-muted aria-pressed:text-ink">{v.name}</button>)}
            {view !== "outfits" && <Pick<Kept> label="Show" options={KEPT} value={show} onChange={setShow} />}
          </div>
          {view === "outfits" ? <div className="pt-10"><WearAgain /></div> : (
            <>
              <FilterBar items={closet} value={filters} onChange={setFilters} />
              <div className="pt-8">{items.length === 1 && view === "editorial" ? (
                <div className="grid gap-10 md:grid-cols-[minmax(0,1.4fr)_minmax(300px,440px)] md:gap-20"><PieceImage item={items[0]} className="h-[52vh] w-full md:h-[72vh]" /><section aria-label={items[0].name}><h2 className="pb-5 font-display text-title">{items[0].name}</h2><ItemDetail key={items[0].id} item={items[0]} onClose={() => undefined} onWear={() => router.push("/studio")} /></section></div>
              ) : items.length ? <Shown items={items} onOpen={setOpen} /> : <p className="text-ink-soft">No piece matches. <button type="button" className="underline underline-offset-4" onClick={() => { setFilters({}); setShow("all"); }}>Clear the filters</button></p>}</div>
            </>
          )}
        </>
      )}
      <Dialog open={open === "new" || !!item} onClose={() => setOpen(null)} title={item?.name ?? "Add a piece"}>
        {item ? <ItemDetail key={item.id} item={item} onClose={() => setOpen(null)} onWear={() => router.push("/studio")} /> : <ClosetForm onDone={() => setOpen(null)} />}
      </Dialog>
    </main>
  );
}
