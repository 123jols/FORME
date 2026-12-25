"use client";
import Link from "next/link";
import { useMemo } from "react";
import type { ClosetItem } from "@/contracts";
import { statistics } from "@/lib/closet-search";
import { formatPHP } from "@/lib/units";
import { useClosetSpace, useLibrary } from "@/state";

/** What the wardrobe says about itself: sentences and names, no charts. */
export function Statistics({ onOpen }: { onOpen(): void }) {
  const closet = useLibrary((s) => s.closet), s = useMemo(() => statistics(closet), [closet]);
  const names = (title: string, rows: { item: ClosetItem; value: string }[]) => rows.length > 0 && (
    <section><h3 className="pb-1 text-small text-muted">{title}</h3><ul>{rows.map(({ item, value }) => (
      <li key={item.id} className="rule-b"><button type="button" className="flex min-h-11 w-full items-center justify-between gap-4 text-left underline-offset-4 hover:underline" onClick={() => { useClosetSpace.getState().focus(item.id); onOpen(); }}><span className="truncate">{item.name}</span><span className="measure shrink-0 text-small">{value}</span></button></li>
    ))}</ul></section>
  );
  const times = (c: ClosetItem) => `${c.worn.length} x`;
  return (
    <div className="grid gap-9">
      <p className="text-lead">{s.total} {s.total === 1 ? "piece" : "pieces"}, {s.available} clean{s.inLaundry.length ? `, ${s.inLaundry.length} in the laundry` : ""}. {s.combinations ? `The clean ones make ${s.combinations} ${s.combinations === 1 ? "outfit" : "outfits"} of a top, a bottom and shoes.` : "There is no complete clean outfit yet."}{s.priced ? ` You typed in prices for ${s.priced}, ${formatPHP(s.spent)} together.` : ""}</p>
      {s.colors.length > 0 && <section><h3 className="pb-2 text-small text-muted">Your colors</h3><ul className="flex h-16">{s.colors.map((c) => <li key={c.name} title={`${c.name}, ${c.count}`} style={{ background: c.hex, flexGrow: c.count }}><span className="sr-only">{c.name}, {c.count}</span></li>)}</ul><p className="pt-2 text-small text-muted">{s.colors.map((c) => c.name).join(", ")}</p></section>}
      {names("Worn most", s.mostWorn.map((item) => ({ item, value: times(item) })))}
      {names("Worn least", s.leastWorn.map((item) => ({ item, value: times(item) })))}
      {names("Cost per wear", s.costPerWear.map(({ item, php }) => ({ item, value: formatPHP(php) })))}
      {names("Never worn, as far as recorded", s.neverWorn.slice(0, 8).map((item) => ({ item, value: "" })))}
      <Link href="/closet" className="btn justify-self-start">Every piece on one page</Link>
    </div>
  );
}
