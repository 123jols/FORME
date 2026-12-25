"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { WARDROBE_CATEGORIES } from "@/data/studio";
import { categoryOf, useGarments, useWardrobe, wearable } from "@/state";
import { openWardrobe } from "./route";

/** Search every wearable piece. */
export function Finder({ open, onClose }: { open: boolean; onClose(): void }) {
  const { garments } = useGarments();
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = garments.filter((g) => {
    if (!wearable(g)) return false;
    const text = [g.name, g.label, g.type, g.fabric, ...g.tags, ...g.colors.map((c) => c.name)].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
  return (
    <Dialog open={open} onClose={onClose} title="Search">
      <label className="grid text-small text-ink-soft">Name, color or fabric<input type="search" autoFocus className="field" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
      <ul aria-live="polite" className="pt-4">
        {found.map((g) => (
          <li key={g.id} className="rule-b"><button type="button" className="flex min-h-14 w-full items-center justify-between gap-4 text-left" onClick={() => { openWardrobe(categoryOf(g), g.id); useWardrobe.getState().focus(g.id); onClose(); }}>
            <span>{g.name}</span><span className="text-small text-muted">{WARDROBE_CATEGORIES.find((c) => c.id === categoryOf(g))?.name}</span>
          </button></li>
        ))}
      </ul>
      {!found.length && <p className="pt-6 text-ink-soft">No piece matches.</p>}
    </Dialog>
  );
}
