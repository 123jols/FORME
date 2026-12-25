/** Where a record keeps its pictures. Browser and server walk through them the same way, so no picture is forgotten on one side. */
import type { BlobRef, ClosetItem, PhotoView } from "@/contracts";
import type { SyncKind } from "./protocol";

const VIEWS: PhotoView[] = ["front", "back", "left", "right", "detail", "label"];
/** The pictures a closet item has besides `image`. Stored in public.closet_images. */
export const PICTURE_ROLES = ["original", ...VIEWS, "print"] as const;
export type PictureRole = (typeof PICTURE_ROLES)[number];
const MAIN: Partial<Record<SyncKind, string>> = { looks: "thumb", closet: "image", collections: "cover" };

type Fields = Record<string, unknown>;
/** "main" is the record's own picture. */
export type Pictures = Partial<Record<"main" | PictureRole, BlobRef>>;
export function picturesOf(kind: SyncKind, record: object): Pictures {
  const main = MAIN[kind], out: Pictures = {};
  if (main && (record as Fields)[main]) out.main = (record as Fields)[main] as BlobRef;
  if (kind !== "closet") return out;
  const { original, photos, print } = record as Partial<ClosetItem>;
  if (original) out.original = original;
  for (const v of VIEWS) if (photos?.[v]) out[v] = photos[v];
  if (print?.image) out.print = print.image;
  return out;
}
/** The same record with these pictures instead. A print without its picture cannot be drawn, so it is left out. */
export function withPictures<R extends object>(kind: SyncKind, record: R, p: Pictures): R {
  const main = MAIN[kind], out = { ...record } as Fields;
  if (main) { if (p.main) out[main] = p.main; else delete out[main]; }
  if (kind !== "closet") return out as R;
  const { print } = record as Partial<ClosetItem>, photos = Object.fromEntries(VIEWS.flatMap((v) => (p[v] ? [[v, p[v]]] : [])));
  if (p.original) out.original = p.original; else delete out.original;
  if (Object.keys(photos).length) out.photos = photos; else delete out.photos;
  if (print && p.print) out.print = { ...print, image: p.print }; else delete out.print;
  return out as R;
}
