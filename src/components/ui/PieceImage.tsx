"use client";
import Image from "next/image";
import { useAppearance } from "@/components/shell/use-appearance";
import type { ClosetItem } from "@/contracts";
import { hsl } from "@/lib/color";
import { useBlobUrl, useGarments } from "@/state";

/** A soft studio light behind clothes that would vanish on the page: dark ones on black, white ones on white. */
export function useBackdrop(colors: string[]): string | undefined {
  const dark = useAppearance() === "carbon", l = /^#[0-9a-f]{6}$/i.test(colors[0] ?? "") ? hsl(colors[0]).l : 0.5;
  if (dark && l < 0.42) return "radial-gradient(circle at 50% 38%, #f0efec, #c9c7c2)";
  return !dark && l > 0.86 ? "radial-gradient(circle at 50% 38%, #e4e3e0, #d2d1cd)" : undefined;
}
/** The person's own photo, or the wearable stand-in, or just the color. Never a picture of something else unlabelled. */
export function PieceImage({ item, className = "" }: { item: Pick<ClosetItem, "image" | "garmentId" | "colors" | "name">; className?: string }) {
  const url = useBlobUrl(item.image), background = useBackdrop(item.colors);
  const { byId } = useGarments();
  const thumb = item.garmentId ? byId[item.garmentId]?.thumb : null;
  if (item.image) return url
    // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
    ? <img src={url} alt="" style={{ background }} className={`object-contain ${className}`} />
    : <span className={`block ${className}`} />;
  if (thumb) return <span style={{ background }} className={`relative block ${className}`}><Image src={thumb} alt="" fill sizes="(max-width: 767px) 50vw, 320px" className="object-contain" /></span>;
  return <span className={`grid place-items-center ${className}`}><span className="aspect-[3/4] h-3/5 border border-line" style={{ background: item.colors[0] ?? "var(--sunk)" }} /></span>;
}
