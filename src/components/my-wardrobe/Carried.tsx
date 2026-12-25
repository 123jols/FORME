"use client";
import { PieceImage } from "@/components/ui/PieceImage";
import { useArrangement, useClosetSpace, useLibrary } from "@/state";

/** The piece under the finger, with a word for what letting go would do. */
export function Carried() {
  const drag = useClosetSpace((s) => s.drag), item = useLibrary((s) => s.closet.find((c) => c.id === drag?.itemId)), { units } = useArrangement();
  if (!drag || !item) return null;
  const { over } = drag, unit = over?.kind === "unit" ? units.find((u) => u.id === over.unitId) : undefined;
  return (
    <div aria-hidden className="!pointer-events-none fixed left-0 top-0 z-notice grid justify-items-center" style={{ transform: `translate(${drag.x}px, ${drag.y}px) translate(-50%, -45%)` }}>
      <PieceImage item={item} className="h-44 w-36" />
      <p className="h-5 whitespace-nowrap pt-2 text-small">{over?.kind === "mannequin" ? "Release to wear" : unit ? `Into ${unit.name}` : ""}</p>
    </div>
  );
}
