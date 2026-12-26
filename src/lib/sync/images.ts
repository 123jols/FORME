/** Where a record keeps its pictures. Browser and server walk through them the same way, so no picture is forgotten on one side. */
import type { BlobRef, ClosetItem, PhotoView, ProductInfo } from "@/contracts";
import type { SyncKind } from "./protocol";

const VIEWS: PhotoView[] = ["front", "back", "left", "right", "detail", "label"];
const MAIN: Partial<Record<SyncKind, string>> = { looks: "thumb", closet: "image", collections: "cover" };

type Fields = Record<string, unknown>;
/**
 * "main" is the record's own picture. The others belong to closet items and are stored in public.closet_images: "original", a PhotoView, "print",
 * "cloth" (photoCloth.atlas), "product:<n>" (product.images), "variant:<id>" and "variant-print:<id>".
 */
export type Pictures = Record<string, BlobRef | undefined>;
export const PRODUCT = "product:";
const variant = (id: string) => `variant:${id}`, variantPrint = (id: string) => `variant-print:${id}`;

export function picturesOf(kind: SyncKind, record: object): Record<string, BlobRef> {
  const main = MAIN[kind], out: Record<string, BlobRef> = {};
  const put = (role: string, ref: BlobRef | undefined) => { if (ref) out[role] = ref; };
  if (main) put("main", (record as Fields)[main] as BlobRef | undefined);
  if (kind !== "closet") return out;
  const { original, photos, print, photoCloth, product } = record as Partial<ClosetItem>;
  put("original", original);
  for (const v of VIEWS) put(v, photos?.[v]);
  put("print", print?.image);
  put("cloth", photoCloth?.atlas);
  product?.images.forEach((ref, i) => put(`${PRODUCT}${i}`, ref));
  for (const v of product?.variants ?? []) { put(variant(v.id), v.image); put(variantPrint(v.id), v.print?.image); }
  return out;
}

/** The same record with these pictures instead. A print or a cloth without its picture cannot be drawn, so it is left out. */
export function withPictures<R extends object>(kind: SyncKind, record: R, p: Pictures): R {
  const main = MAIN[kind], out = { ...record } as Fields;
  const put = (field: string, value: unknown) => { if (value) out[field] = value; else delete out[field]; };
  if (main) put(main, p.main);
  if (kind !== "closet") return out as R;
  const { print, photoCloth, product } = record as Partial<ClosetItem>, photos = Object.fromEntries(VIEWS.flatMap((v) => (p[v] ? [[v, p[v]]] : [])));
  put("original", p.original);
  put("photos", Object.keys(photos).length > 0 && photos);
  put("print", print && p.print && { ...print, image: p.print });
  put("photoCloth", photoCloth && p.cloth && { ...photoCloth, atlas: p.cloth });
  put("product", product && productWith(product, p));
  return out as R;
}
function productWith(product: ProductInfo, p: Pictures): ProductInfo {
  const place = (role: string) => Number(role.slice(PRODUCT.length));
  return {
    ...product, images: Object.keys(p).filter((r) => r.startsWith(PRODUCT)).sort((a, b) => place(a) - place(b)).flatMap((r) => p[r] ?? []),
    variants: product.variants.map(({ print, ...v }) => {
      delete v.image; // v is a copy
      const image = p[variant(v.id)], own = p[variantPrint(v.id)];
      return { ...v, ...(image ? { image } : {}), ...(print && own ? { print: { ...print, image: own } } : {}) };
    }),
  };
}
/** For the table: where a print or cloth lies stays, the pictures themselves are rows of their own. */
export function withoutPictures({ print, photoCloth, product }: Pick<ClosetItem, "print" | "photoCloth" | "product">): Fields {
  const bare = (o: object) => ({ ...o, image: undefined, atlas: undefined });
  return {
    ...(print ? { print: bare(print) } : {}), ...(photoCloth ? { photoCloth: bare(photoCloth) } : {}),
    ...(product ? { product: { ...product, images: [], variants: product.variants.map((v) => ({ ...v, image: undefined, print: v.print && bare(v.print) })) } } : {}),
  };
}
/** Pictures of `mine` that are still to be sent join a copy from elsewhere, together with where a print or cloth lies. */
export function keepShapes<R extends object>(record: R, mine: object, unsent: Pictures): R {
  const r = record as Partial<ClosetItem>, m = mine as Partial<ClosetItem>;
  return {
    ...record, ...(unsent.print ? { print: m.print } : {}), ...(unsent.cloth ? { photoCloth: m.photoCloth } : {}),
    ...(r.product ? { product: { ...r.product, variants: r.product.variants.map((v) => (unsent[variantPrint(v.id)] ? { ...v, print: m.product?.variants.find((x) => x.id === v.id)?.print } : v)) } } : {}),
  };
}
