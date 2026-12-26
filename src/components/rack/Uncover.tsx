"use client";
import { toast } from "@/components/shell/toast";
import { layerOf } from "@/lib/outfit";
import { rackCategoryOf, useGarments, useRackStore, useStudio } from "@/state";

/** Something lies over the shirt: one press takes the outermost piece off, and Undo puts it back. */
export function Uncover({ className = "" }: { className?: string }) {
  const { byId } = useGarments(), items = useStudio((s) => s.outfit.items);
  const torso = items.flatMap((i) => { const g = byId[i.garmentId]; return g && (g.slot === "top" || g.slot === "outerwear") ? [{ i, g }] : []; }).sort((a, b) => layerOf(b.i, b.g) - layerOf(a.i, a.g));
  const outer = torso[0];
  if (torso.length < 2 || !outer) return null;
  const word = { hoodies: "hoodie", shirts: "shirt", blouses: "blouse", dresses: "dress" }[rackCategoryOf(outer.g) as string] ?? "jacket";
  const off = () => {
    useRackStore.getState().takeOff(outer.i.closetItemId ?? outer.i.garmentId);
    toast(`The ${word} is off`, { action: { label: "Undo", run: () => useStudio.getState().undo() } });
  };
  return <button type="button" data-testid="rack-uncover" className={`btn ${className}`} onClick={off}>Take off {word}</button>;
}
