"use client";
import { useState } from "react";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { Pick } from "@/components/ui/Pick";
import type { ClosetItem } from "@/contracts";
import { LAUNDRY_STATES } from "@/data/closet-space";
import { FABRICS, FITS } from "@/data/studio";
import { costPerWear } from "@/lib/budget";
import { isStorage } from "@/lib/closet-space";
import { isOwned, isSample, statusOf } from "@/lib/owned";
import { localDay } from "@/lib/id";
import { formatPHP } from "@/lib/units";
import { useArrangement, useClosetSpace, useLibrary } from "@/state";
import { STATUSES } from "@/components/shop/words";
import { WearAction } from "./WearAction";
import { ClosetForm } from "./ClosetForm";

/** Everything known about one owned piece and everything that can be done with it. */
export function ItemDetail({ item, onClose, onWear }: { item: ClosetItem; onClose(): void; /** After it went onto the mannequin. */ onWear?(): void }) {
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const { removeClosetItem, logWear, patchClosetItem } = useLibrary();
  const { undress, move, setLaundry, returnHome, toggleFavorite, duplicateItem } = useClosetSpace();
  const a = useArrangement();
  if (editing) return <ClosetForm item={item} onDone={() => setEditing(false)} />;

  const cost = costPerWear(item), last = item.worn.at(-1);
  const owned = isOwned(item);
  const units = a.units.filter(isStorage), home = a.homeOf[item.id] ?? "", washed = a.units.find((u) => u.id === a.unitOf[item.id])?.kind === "basket";
  const lies = a.unitOf[item.id] ?? "", row = washed ? [] : a.in[lies] ?? [], at = row.findIndex((c) => c.id === item.id);
  const say = (text: string, undo: () => void) => toast(text, { action: { label: "Undo", run: undo } });
  const rows: [string, string | undefined][] = [
    ["Category", item.category], ["Brand", item.brand], ["Size", item.size], ["Fabric", item.fabric && FABRICS[item.fabric]], ["Fit", FITS.find((f) => f.id === item.fit)?.name],
    ["Pattern", item.pattern], ["Neckline", item.neckline], ["Sleeve", item.sleeve], ["Length", item.length],
    ["Price", item.pricePHP === undefined ? undefined : formatPHP(item.pricePHP)], ["Bought", item.purchasedAt],
    ["Worn", !owned ? undefined : item.worn.length ? `${item.worn.length} ${item.worn.length === 1 ? "time" : "times"}, last ${last?.slice(0, 10)}` : "Not recorded yet"],
    ["Cost per wear", !owned || cost === null ? undefined : formatPHP(cost)],
  ];
  return (
    <div className="grid content-start gap-5">
      <WearAction item={item} onWorn={onWear} aside={<>
        <button type="button" className="btn" aria-pressed={item.favorite} onClick={() => toggleFavorite(item.id)}>{item.favorite ? "In favorites" : "Favorite"}</button>
        {!owned && <button type="button" data-testid="item-own" className="btn" onClick={() => { const was = statusOf(item); patchClosetItem(item.id, { status: "owned" }); say(`${item.name} is yours`, () => patchClosetItem(item.id, { status: was })); }}>I own this now</button>}
      </>} />
      {isSample(item) && <p data-testid="item-sample" className="text-small">Test piece</p>}
      <dl>{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex min-h-9 items-center justify-between gap-6 text-small"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>
      {item.notes && <p className="text-small text-ink-soft">{item.notes}</p>}
      <div className="grid justify-items-start">
        {units.length > 0 && <Pick label="Kept in" options={units} value={home} onChange={(id) => { const to = units.find((u) => u.id === id); if (to && !washed) say(`Moved to ${to.name}`, move(item.id, id)); else if (to) say(`Put away in ${to.name}, clean`, move(item.id, id)); }} />}
        {!owned && <Pick label="Status" options={STATUSES} value={statusOf(item)} onChange={(status) => patchClosetItem(item.id, { status })} />}
        {item.laundry !== "clean" && <Choice label="Laundry" options={LAUNDRY_STATES.filter((x) => x.id !== "clean")} value={item.laundry} onChange={(to) => say(`${item.name}: ${LAUNDRY_STATES.find((x) => x.id === to)?.name.toLowerCase()}`, setLaundry(item.id, to))} />}
        {owned && <div className="flex flex-wrap gap-x-5">
          {item.laundry !== "clean" && <button type="button" data-testid="item-clean" className="btn" onClick={() => say(washed ? `${item.name} is clean. Put it away when you are ready.` : `${item.name} is clean`, setLaundry(item.id, "clean"))}>Mark clean</button>}
          {washed ? <button type="button" data-testid="item-return" className="btn" onClick={() => say(`${item.name} is clean and back in its place`, returnHome(item.id))}>Return to {a.units.find((u) => u.id === home)?.name ?? "its place"}</button>
            : <button type="button" data-testid="item-laundry" className="btn" onClick={() => say(`${item.name} is in the laundry basket`, setLaundry(item.id, "laundry"))}>Add to laundry</button>}
        </div>}
        {owned && <button type="button" className="btn" disabled={last === localDay()} onClick={() => { logWear({ closetItemIds: [item.id] }); toast("Marked as worn today"); }}>{last === localDay() ? "Worn today" : "I wore it today"}</button>}
        <button type="button" data-testid="item-edit" className="btn" onClick={() => setEditing(true)}>Edit</button>
        <button type="button" className="btn text-muted" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Less" : "More"}</button>
        {more && <>
          {row.length > 1 && <div className="flex gap-x-5">
            <button type="button" className="btn" disabled={at <= 0} onClick={() => move(item.id, lies, at - 1)}>Move earlier</button>
            <button type="button" className="btn" disabled={at === row.length - 1} onClick={() => move(item.id, lies, at + 1)}>Move later</button>
          </div>}
          <button type="button" className="btn" onClick={() => { const c = duplicateItem(item.id); if (c) toast(`${c.name} added beside it`); }}>Duplicate</button>
          <button type="button" className="btn" onClick={() => { undress(item.id); const undo = removeClosetItem(item.id); onClose(); say(`${item.name} removed`, undo); }}>Remove from wardrobe</button>
        </>}
      </div>
    </div>
  );
}
