import { Vector3 } from "three";
import { createGlide, type Glide } from "@/motion/wardrobe";
import type { Piece } from "./piece";
import type { Picture } from "./picture";
import type { Thin } from "./thin";

export type Body = Piece | Picture;
export const isPiece = (b: Body): b is Piece => "cloth" in b;
/** Coming forward, and the change from cut-out photo to shape. */
export const BIG_MS = 420, SWAP_S = 0.6;

/** One thing on the rack. While its shape is being made, `cover` holds its place: the cut-out photo, or the shape it had before. */
export class Hung {
  thin: Thin | null = null;
  /** Its origin (the hook, or the middle) as last drawn, world metres, and its size. */ readonly at = new Vector3();
  size = 1;
  /** 0: on the rail. 1: in front, facing the camera. */ readonly big: Glide;
  /** Half widths on the rail, eased when the piece becomes another one. */ wide: { rest: number; edge: number; front: number } | null = null;
  /** 0: only the cover is seen. 1: only the body. */ swap = 0;
  constructor(readonly key: string, public body: Body, public cover: Body | null, big: number) { this.big = createGlide(big, BIG_MS); }

  get piece(): Piece | null { return isPiece(this.body) ? this.body : null; }
  /** What is seen, and what a pointer meets. */ get seen(): Body { return this.body.ready || !this.cover ? this.body : this.cover; }
  /** Gives up everything except what is seen, which a new Hung then uses as its cover. */
  hand(): Body | null {
    // A new picture that has only just arrived has not been seen by anybody yet.
    const seen = this.cover && this.swap < 0.5 ? this.cover : this.seen, keep = seen.ready && seen.shown > 0 ? seen : null;
    this.thin?.dispose(); this.thin = null;
    for (const b of [this.body, this.cover]) if (b && b !== keep) b.dispose();
    return keep;
  }
  /** The shape could not be made: the picture stays, as what it is. */
  settleForCover(): boolean {
    if (!this.cover) return false;
    this.body.dispose(); this.body = this.cover; this.cover = null; this.swap = 1;
    return true;
  }
  uncover(): void { this.cover?.dispose(); this.cover = null; }
  dispose(): void { this.thin?.dispose(); this.body.dispose(); this.cover?.dispose(); }
}
/** Both at once for a moment, the new one first, so that nothing shines through. */
export const crossfade = (swap: number): { body: number; cover: number } => ({ body: Math.min(1, swap / 0.55), cover: Math.min(1, (1 - swap) / 0.45) });
