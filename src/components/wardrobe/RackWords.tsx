"use client";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import type { WardrobeRack } from "@/contracts";
import { useGarments, useWardrobe } from "@/state";

const RACKS: { id: WardrobeRack; name: string }[] = [{ id: "all", name: "All pieces" }, { id: "favorites", name: "Favorites" }, { id: "owned", name: "Mine only" }];

/** What hangs here: everything, the favorite rack, or only owned clothes. The closet itself is one step away. */
export function RackWords() {
  const { rack, setRack, recent, rewear } = useWardrobe();
  const { byId } = useGarments();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex gap-6 whitespace-nowrap">
      <div role="group" aria-label="Clothes shown" className="flex gap-6">
        {RACKS.map((r) => <button key={r.id} type="button" aria-pressed={rack === r.id} onClick={() => setRack(r.id)} className="btn text-muted aria-pressed:text-ink">{r.name}</button>)}
      </div>
      {recent.length > 0 && <button type="button" className="btn text-muted" onClick={() => setOpen(true)}>Recent</button>}
      <Link href="/wardrobe" data-testid="open-closet" className="btn text-muted">My Wardrobe</Link>
      <Dialog open={open} onClose={() => setOpen(false)} title="Recent combinations">
        <ul>
          {recent.map((c) => (
            <li key={c.at} className="flex min-h-16 items-center justify-between gap-6 rule-b">
              <span className="text-small">{c.items.flatMap((i) => byId[i.garmentId]?.name ?? []).join(", ")}</span>
              <button type="button" className="btn" onClick={() => { rewear(c); setOpen(false); }}>Wear again</button>
            </li>
          ))}
        </ul>
      </Dialog>
    </div>
  );
}
