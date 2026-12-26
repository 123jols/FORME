"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/shell/toast";
import { Page } from "@/components/ui/Page";
import { BUDGETS } from "@/data/studio";
import { outfitBudget, preferOwned } from "@/lib/budget";
import { itemColor } from "@/lib/outfit";
import { itemSearch } from "@/lib/shopping";
import { formatPHP, formatRange } from "@/lib/units";
import { useGarments, useLibrary, usePrefs, useStudio } from "@/state";
import { useWishlist } from "@/state/shop";
import { Shops } from "./Shops";

export function Budget() { return <Page title="Budget" back="/wishlist" actions={<Link href="/wishlist" className="btn">Wishlist</Link>}><Sheet /></Page>; }

function Sheet() {
  const router = useRouter();
  const { outfit, applyItems } = useStudio(), wishlist = useWishlist(), { closet, addWish } = useLibrary(), { budget, setPrefs } = usePrefs();
  const { byId, status } = useGarments();
  const [owned, setOwned] = useState(true);
  const look = owned ? preferOwned(outfit, closet) : outfit, sum = outfitBudget(look, byId, closet, wishlist, budget);
  if (status !== "ready") return <p role="status" className="text-ink-soft">{status === "error" ? "The clothes could not be loaded. Reload the page to try again." : "Opening the catalogue"}</p>;
  const verdict = { none: "", within: `Within ${formatPHP(budget ?? 0)}`, maybe: `Around ${formatPHP(budget ?? 0)}, it depends on what you find`, over: `Over ${formatPHP(budget ?? 0)}` }[sum.verdict];
  return (
    <div className="grid gap-14 md:grid-cols-[minmax(280px,360px)_1fr] md:gap-20">
      <section aria-label="Limit" className="grid content-start gap-3">
        <p className="text-small text-muted">{outfit.name}, still to buy</p>
        <p aria-live="polite" className="measure text-title">{sum.total[1] === 0 ? "Nothing" : formatRange(sum.total)}</p>
        {verdict && <p className="text-ink-soft">{verdict}</p>}
        <p className="text-small text-muted">Prices are rough estimates for the Philippines, except those you typed yourself.</p>
        <div role="group" aria-label="Budget" className="grid justify-items-start pt-4">
          {BUDGETS.map((b) => <button key={b} type="button" aria-pressed={budget === b} className="btn text-muted aria-pressed:text-ink" onClick={() => setPrefs({ budget: b })}>Under {formatPHP(b)}</button>)}
          <button type="button" aria-pressed={budget === null} className="btn text-muted aria-pressed:text-ink" onClick={() => setPrefs({ budget: null })}>No limit</button>
        </div>
        <label className="text-small text-ink-soft">Your own limit, PHP<input className="field" inputMode="numeric" maxLength={8} value={budget ?? ""} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); setPrefs({ budget: n || null }); }} /></label>
        <label className="flex min-h-hit items-center gap-3 text-small"><input type="checkbox" className="size-4 accent-[var(--ink)]" checked={owned} onChange={(e) => setOwned(e.target.checked)} />Use what I own first</label>
        {look.items.some((x, i) => x !== outfit.items[i]) && <button type="button" className="btn justify-self-start" onClick={() => { applyItems(look.items, { ignoreLocks: true }); router.push("/studio"); }}>Wear the owned version</button>}
      </section>
      <ol>
        {sum.pieces.map((p, n) => {
          const item = look.items[n], g = byId[p.garmentId], wished = wishlist.some((w) => w.garmentId === p.garmentId && !w.bought);
          return (
            <li key={p.garmentId} className="grid gap-1 py-4 rule-b">
              <div className="flex items-baseline justify-between gap-6"><span className="text-lead">{p.name}</span><span className="measure text-small">{p.kind === "owned" ? "Owned" : p.kind === "unknown" ? "Unknown" : formatRange(p.range)}</span></div>
              <p className="text-small text-muted">{g ? itemColor(item, g).name : ""}{p.kind === "yours" ? ", your price" : p.kind === "estimate" ? ", estimate" : ""}</p>
              {g && p.kind !== "owned" && <div className="flex flex-wrap items-start gap-x-6">
                <Shops query={itemSearch(item, g)} />
                <button type="button" className="btn" disabled={wished} onClick={() => { addWish({ name: g.name, slot: g.slot, type: g.type, color: itemColor(item, g).name, garmentId: g.id }); toast(`${g.name} is on your wishlist`); }}>{wished ? "On your wishlist" : "Add to wishlist"}</button>
              </div>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
