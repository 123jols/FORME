"use client";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { toast } from "@/components/shell/toast";
import { Choice } from "@/components/ui/Choice";
import { Dialog } from "@/components/ui/Dialog";
import { Page } from "@/components/ui/Page";
import type { Slot, WishlistItem } from "@/contracts";
import { SLOTS } from "@/data/studio";
import { localDay } from "@/lib/id";
import { searchTerms } from "@/lib/shopping";
import { formatPHP } from "@/lib/units";
import { useLibrary } from "@/state";
import { useWishlist } from "@/state/shop";
import { Shops } from "./Shops";
import { Unlocks } from "./Unlocks";

/** Only web addresses become links; anything else a person types is refused. */
export const webAddress = (v: string): string | null => { try { const u = new URL(v.trim()); return u.protocol === "https:" || u.protocol === "http:" ? u.href : null; } catch { return null; } };

export function Wishlist() {
  const [adding, setAdding] = useState(false);
  useLayoutEffect(() => () => setAdding(false), []);
  return (
    <Page title="Wishlist" back="/wardrobe" actions={<><Link href="/budget" className="btn">Budget</Link><button type="button" className="btn btn-solid" onClick={() => setAdding(true)}>Add a wish</button></>}>
      <List /><Unlocks />
      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a wish"><Form onDone={() => setAdding(false)} /></Dialog>
    </Page>
  );
}

function List() {
  const wishlist = useWishlist(), { closet, patchWish, removeWish, addClosetItem, patchClosetItem, removeClosetItem } = useLibrary();
  /** A wish that already has its place in the wardrobe is a thing there, with a status. */
  const thing = (w: WishlistItem) => closet.find((c) => c.id === w.id);
  const [editing, setEditing] = useState<string | null>(null);
  useLayoutEffect(() => () => setEditing(null), []);
  const open = wishlist.filter((w) => !w.bought), bought = wishlist.filter((w) => w.bought), priced = open.filter((w) => w.pricePHP !== undefined);
  const edited = wishlist.find((w) => w.id === editing);
  const buy = (w: WishlistItem) => {
    const it = thing(w);
    if (it) { patchClosetItem(it.id, { status: "owned" }); toast(`${w.name} is yours`, { action: { label: "Undo", run: () => patchClosetItem(it.id, { status: it.status }) } }); return; }
    patchWish(w.id, { bought: true });
    toast(`${w.name} marked as bought`, { action: { label: "Add to closet", run: () => addClosetItem({ name: w.name, slot: w.slot, type: w.type, colors: [], season: [], occasions: [], purchasedAt: localDay(), ...(w.pricePHP !== undefined ? { pricePHP: w.pricePHP } : {}), ...(w.garmentId ? { garmentId: w.garmentId } : {}) }) } });
  };
  if (!wishlist.length) return <p className="max-w-sm pt-8 text-lead text-ink-soft">Nothing here yet. Add a piece you are looking for, or send one from the budget page.</p>;
  return (
    <>
      {priced.length > 0 && <p className="pb-6 text-ink-soft">{formatPHP(priced.reduce((n, w) => n + (w.pricePHP ?? 0), 0))} for the {priced.length === 1 ? "piece" : `${priced.length} pieces`} with a price</p>}
      <ul className="max-w-3xl">
        {[...open, ...bought].map((w) => (
          <li key={w.id} className={`grid gap-1 py-5 rule-t ${w.bought ? "text-muted" : ""}`}>
            <div className="flex items-baseline justify-between gap-6"><h2 className="text-lead">{w.name}</h2>{w.pricePHP !== undefined && <span className="measure text-small">{formatPHP(w.pricePHP)}</span>}</div>
            {(w.note || w.bought) && <p className="text-small">{w.bought ? "Bought" : w.note}</p>}
            <div className="flex flex-wrap items-start gap-x-6">
              {w.url && <a href={w.url} target="_blank" rel="noopener noreferrer" className="btn">Open the page</a>}
              {!w.bought && <Shops query={searchTerms({ type: w.type || w.name, color: w.color })} />}
              <button type="button" className="btn" onClick={() => (w.bought ? patchWish(w.id, { bought: false }) : buy(w))}>{w.bought ? "Not bought yet" : "Bought it"}</button>
              <button type="button" className="btn" onClick={() => setEditing(w.id)}>Edit</button>
              <button type="button" className="btn" onClick={() => { const undo = thing(w) ? removeClosetItem(w.id) : removeWish(w.id); toast(`${w.name} removed`, { action: { label: "Undo", run: undo } }); }}>Remove</button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!edited} onClose={() => setEditing(null)} title="Edit wish">{edited && <Form key={edited.id} item={edited} onDone={() => setEditing(null)} />}</Dialog>
    </>
  );
}

function Form({ item, onDone }: { item?: WishlistItem; onDone(): void }) {
  const { closet, addWish, patchWish, patchClosetItem } = useLibrary();
  const [f, setF] = useState({ name: item?.name ?? "", color: item?.color ?? "", url: item?.url ?? "", price: item?.pricePHP?.toString() ?? "", note: item?.note ?? "" });
  const [slot, setSlot] = useState<Slot>(item?.slot ?? "top");
  const [wrong, setWrong] = useState(false);
  const field = (key: keyof typeof f, label: string, max: number, extra?: React.InputHTMLAttributes<HTMLInputElement>) => <label className="text-small text-ink-soft">{label}<input className="field" maxLength={max} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...extra} /></label>;
  return (
    <form className="grid gap-5" onSubmit={(e) => {
      e.preventDefault();
      const url = f.url.trim() ? webAddress(f.url) : undefined, name = f.name.trim(), price = f.price.replace(/\D/g, "");
      if (url === null) { setWrong(true); return; }
      const row = { name, slot, type: item?.type ?? name.toLowerCase(), color: f.color.trim() || undefined, url, pricePHP: price ? Number(price) : undefined, note: f.note.trim() || undefined };
      const it = item && closet.find((c) => c.id === item.id);
      if (it) patchClosetItem(it.id, { name, slot, type: row.type, notes: row.note, pricePHP: row.pricePHP, ...(it.product ? { product: { ...it.product, url } } : {}) });
      else if (item) patchWish(item.id, row); else addWish(row);
      onDone();
    }}>
      {field("name", "What is it", 80, { required: true, autoFocus: true })}
      <Choice label="Kind" options={SLOTS} value={slot} onChange={(v) => setSlot(v)} />
      {field("color", "Color", 40)}
      {field("url", "Link", 500, { inputMode: "url", "aria-invalid": wrong, onInput: () => setWrong(false) })}
      {wrong && <p role="alert" className="text-small text-danger">That is not a web address. It should start with https://</p>}
      {field("price", "Price you saw, PHP", 8, { inputMode: "numeric" })}
      {field("note", "Note", 200)}
      <button type="submit" className="btn btn-solid justify-self-start" disabled={!f.name.trim()}>{item ? "Save" : "Add"}</button>
    </form>
  );
}
