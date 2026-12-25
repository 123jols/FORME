"use client";
import Image from "next/image";
import type { Outfit, SavedLook } from "@/contracts";
import { useBlobUrl, useGarments } from "@/state";
import { LookSketch } from "./LookSketch";
import { sketchOf } from "./sketch";
import { STARTER_IMAGES } from "./starter-images";

/** The studio's picture of a look. Without one, a drawing in its real colors, never a stand-in photo. */
export function LookPicture({ look, className = "", sizes = "(max-width: 767px) 60vw, 360px" }: { look: Outfit | SavedLook; className?: string; sizes?: string }) {
  const url = useBlobUrl("thumb" in look ? look.thumb : undefined);
  const { byId } = useGarments();
  const starter = STARTER_IMAGES[look.id];
  if (url) return (
    // eslint-disable-next-line @next/next/no-img-element -- a blob URL cannot go through the image optimiser
    <img src={url} alt="" draggable={false} className={`block object-cover ${className}`} />
  );
  if (starter) return <span className={`relative block ${className}`}><Image src={starter} alt="" fill sizes={sizes} className="object-cover" /></span>;
  return <LookSketch pieces={sketchOf(look, byId)} className={className} />;
}
