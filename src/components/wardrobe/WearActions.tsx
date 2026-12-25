"use client";
import type { GarmentDef } from "@/contracts";
import { canLayer } from "@/lib/outfit";
import { useGarments, useStudio, useWardrobe } from "@/state";

/** Wear, keep, compare, favorite, inspect, and a look under the jacket. Undo and redo sit beside them. */
export function WearActions({ garment, layout = "row" }: { garment: GarmentDef; /** wear: only the full-width button. stack: everything, the button last and full width. */ layout?: "row" | "wear" | "stack" }) {
  const w = useWardrobe();
  const items = useStudio((s) => s.outfit.items);
  const { remove, toggleLock } = useStudio();
  const locked = items.some((i) => i.garmentId === garment.id && i.locked);
  const { byId } = useGarments();
  const worn = items.some((i) => i.garmentId === garment.id);
  const jacket = garment.slot === "top" ? items.map((i) => byId[i.garmentId]).find((g) => g?.slot === "outerwear") : undefined;
  const under = canLayer(garment) && !worn && items.some((i) => byId[i.garmentId]?.slot === garment.slot);
  const favorite = w.favorites.includes(garment.id);
  const hold = (on: boolean) => () => w.setCompare(on);
  const wear = <button type="button" data-testid="wardrobe-wear" className={`btn btn-solid ${layout === "row" ? "" : "w-full"}`} disabled={!w.preview && worn} onClick={() => w.wear(garment.id)}>{!w.preview && worn ? "Wearing" : "Wear this"}</button>;
  if (layout === "wear") return wear;
  return (
    <div className={`flex flex-wrap items-center gap-x-6 ${layout === "row" ? "justify-end" : ""}`}>
      {jacket && (
        <button type="button" className="btn" aria-pressed={w.peek !== null} onClick={() => w.setPeek(w.peek ? null : jacket.controls.includes("open") ? "open" : "hide")}>{w.peek ? "Jacket as it was" : jacket.controls.includes("open") ? "Open jacket" : "Hide jacket"}</button>
      )}
      {under && <button type="button" className="btn" aria-pressed={w.layering} title="Wear it over the piece you have on" onClick={() => w.setLayering(!w.layering)}>Layer over</button>}
      {!w.inspecting && <button type="button" className="btn" onClick={() => { w.focus(garment.id); w.setInspecting(true); }}>Inspect</button>}
      <button type="button" className="btn" aria-pressed={favorite} onClick={() => w.toggleFavorite(garment.id)}>{favorite ? "In favorites" : "Favorite"}</button>
      <button type="button" className="btn touch-none select-none" disabled={!w.preview} aria-pressed={w.comparing} title="Hold to see the outfit as it was"
        onPointerDown={hold(true)} onPointerUp={hold(false)} onPointerLeave={hold(false)} onPointerCancel={hold(false)} onBlur={hold(false)} onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); w.setCompare(true); } }} onKeyUp={hold(false)}>Hold to compare</button>
      {w.preview ? <button type="button" className="btn" onClick={w.keepOriginal}>Keep original</button> : worn && <><button type="button" className="btn" aria-pressed={locked} title="Locked pieces stay when a new outfit is put on" onClick={() => toggleLock(garment.id)}>{locked ? "Locked" : "Lock"}</button><button type="button" className="btn" onClick={() => remove(garment.id)}>Take off</button></>}
      {wear}
    </div>
  );
}
