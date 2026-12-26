/** How each kind of record in LibraryData maps to its tables. */
import type { ZodType } from "zod";
import { isoTime } from "@/lib/sync/protocol";
import type { ClosetItem, LibraryData, OutfitVersion } from "@/contracts";
import { picturesOf, withoutPictures, withPictures } from "@/lib/sync/images";
import {
  bodyProfileSchema, calendarSchema, closetItemSchema, collectionSchema, savedLookSchema, versionSchema, wearSchema, wishlistSchema,
} from "@/state/schema";

export type Kind = "looks" | "collections" | "closet" | "wishlist" | "calendar" | "wears" | "profiles" | "versions";
export interface KindMap {
  looks: LibraryData["looks"][number]; collections: LibraryData["collections"][number]; closet: LibraryData["closet"][number];
  wishlist: LibraryData["wishlist"][number]; calendar: LibraryData["calendar"][number]; wears: LibraryData["wears"][number];
  profiles: LibraryData["profiles"][number]; versions: OutfitVersion;
}
type Raw = Record<string, unknown>;
interface Child {
  table: string; parent: string;
  /** Rows for the parents named in $2, out of the records in $1. */ insert: string;
  /** Expression that gives the children of parent t as jsonb. */ read: string;
}
export interface Entity {
  table: string; schema: ZodType<Raw>;
  /** column -> type, besides id and updated_at */ columns: Record<string, string>;
  /** image column -> field name */ image?: [column: string, field: string];
  child?: Child;
  fromRow?(r: Raw): Raw;
  /** The record has pictures beside `image`. They travel as rows { role, path } in the column-less key "pictures". */ pictures?: true;
  /** The record type has no updatedAt of its own. */ noStamp?: boolean;
  max: number;
}
const schemaOf = (s: unknown) => s as ZodType<Raw>;
const records = (fields: string) => `jsonb_to_recordset($1::text::jsonb) as r(id text, ${fields})`;
const wanted = "r.id in (select jsonb_array_elements_text($2::text::jsonb))";

export const ENTITIES: Record<Kind, Entity> = {
  looks: {
    table: "outfits", schema: schemaOf(savedLookSchema), max: 5000, image: ["thumb_path", "thumb"],
    columns: {
      number: "integer", name: "text", note: "text", pose: "text", appearance: "text", tags: "text[]", occasions: "text[]", scene: "text",
      lighting: "jsonb", camera: "jsonb", body_profile_id: "text", thumb_path: "text", favorite: "boolean", source: "jsonb", view: "text", created_at: "timestamptz",
    },
    child: {
      table: "outfit_items", parent: "outfit_id",
      insert: `insert into public.outfit_items (user_id, outfit_id, position, garment_id, color_id, hex, fabric, fit, controls, size, locked, closet_item_id, layer)
        select auth.uid(), r.id, e.n - 1, i."garmentId", i."colorId", i.hex, i.fabric, i.fit, i.controls, i.size, i.locked, i."closetItemId", i.layer
        from ${records("items jsonb")}, jsonb_array_elements(r.items) with ordinality as e(v, n),
          jsonb_to_record(e.v) as i("garmentId" text, "colorId" text, hex text, fabric text, fit text, controls jsonb, size text, locked boolean, "closetItemId" text, layer real) where ${wanted}`,
      read: `jsonb_build_object('items', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('garmentId', i.garment_id, 'colorId', i.color_id, 'hex', i.hex,
        'fabric', i.fabric, 'fit', i.fit, 'controls', i.controls, 'size', i.size, 'locked', i.locked, 'closetItemId', i.closet_item_id, 'layer', i.layer)) order by i.position)
        from public.outfit_items i where i.user_id = t.user_id and i.outfit_id = t.id), '[]'))`,
    },
    // null means "the appearance decides", so it must survive.
    fromRow: (r) => ({ ...r, scene: r.scene ?? null }),
  },
  collections: {
    table: "collections", schema: schemaOf(collectionSchema), max: 1000, image: ["cover_path", "cover"],
    columns: { name: "text", note: "text", cover_look_id: "text", cover_path: "text", created_at: "timestamptz" },
    child: {
      table: "collection_items", parent: "collection_id",
      insert: `insert into public.collection_items (user_id, collection_id, position, look_id)
        select auth.uid(), r.id, e.n - 1, e.v from ${records("look_ids jsonb")}, jsonb_array_elements_text(r.look_ids) with ordinality as e(v, n) where ${wanted}`,
      read: `jsonb_build_object('look_ids', coalesce((select jsonb_agg(i.look_id order by i.position) from public.collection_items i where i.user_id = t.user_id and i.collection_id = t.id), '[]'))`,
    },
  },
  closet: {
    table: "closet_items", schema: schemaOf(closetItemSchema), max: 5000, image: ["image_path", "image"],
    columns: {
      name: "text", slot: "text", type: "text", colors: "text[]", fabric: "text", fit: "text", season: "text[]", occasions: "text[]", brand: "text", size: "text",
      garment_id: "text", image_path: "text", price_php: "double precision", purchased_at: "text", worn: "text[]", laundry: "text", favorite: "boolean", notes: "text", created_at: "timestamptz",
      category: "text", place: "jsonb", home: "jsonb", print: "jsonb", pattern: "text", neckline: "text", sleeve: "text", length: "text", details: "text[]", image_hash: "text", laundry_at: "text",
      status: "text", in_bag: "boolean", sample: "text", rack_category: "text", product: "jsonb", photo_cloth: "jsonb", photo_marks: "jsonb", measures: "jsonb",
    },
    pictures: true,
    child: {
      table: "closet_images", parent: "item_id",
      // Only files that were uploaded by the same person.
      insert: `insert into public.closet_images (user_id, item_id, role, path)
        select auth.uid(), r.id, p.role, m.path from ${records("pictures jsonb")}, jsonb_to_recordset(r.pictures) as p(role text, path text)
        join public.media m on m.user_id = auth.uid() and m.path = p.path where ${wanted}`,
      read: `jsonb_build_object('pictures', coalesce((select jsonb_agg(jsonb_build_object('role', i.role, 'path', i.path)) from public.closet_images i where i.user_id = t.user_id and i.item_id = t.id), '[]'))`,
    },
  },
  wishlist: {
    table: "wishlist_items", schema: schemaOf(wishlistSchema), max: 5000,
    columns: { name: "text", slot: "text", type: "text", color: "text", garment_id: "text", note: "text", bought: "boolean", created_at: "timestamptz" },
    child: {
      table: "product_references", parent: "wishlist_id",
      insert: `insert into public.product_references (user_id, wishlist_id, url, price_php)
        select auth.uid(), r.id, r.url, r.price_php from ${records("url text, price_php double precision")} where ${wanted} and num_nonnulls(r.url, r.price_php) > 0`,
      read: `coalesce((select jsonb_build_object('url', i.url, 'price_php', i.price_php) from public.product_references i where i.user_id = t.user_id and i.wishlist_id = t.id), '{}')`,
    },
  },
  calendar: {
    table: "calendar_entries", schema: schemaOf(calendarSchema), max: 10000,
    columns: { date: "date", look_id: "text", occasion: "text", note: "text", worn: "boolean" },
  },
  wears: {
    table: "wear_events", schema: schemaOf(wearSchema), max: 20000, noStamp: true,
    columns: { date: "date", look_id: "text", closet_item_ids: "text[]", garment_ids: "text[]", created_at: "timestamptz" },
  },
  profiles: {
    table: "body_profiles", schema: schemaOf(bodyProfileSchema), max: 100,
    columns: { name: "text", silhouette: "text", finish: "text", model: "text", preferred_fit: "text", pose: "text", view: "text", camera: "jsonb", look_ids: "text[]" },
    child: {
      table: "body_measurements", parent: "profile_id",
      insert: `insert into public.body_measurements (user_id, profile_id, key, value, overridden)
        select auth.uid(), r.id, e.key, e.value::double precision, r.overrides ? e.key from ${records("measurements jsonb, overrides jsonb")}, jsonb_each_text(r.measurements) e where ${wanted}`,
      read: `(select jsonb_build_object('measurements', coalesce(jsonb_object_agg(i.key, i.value), '{}'), 'overrides', coalesce(jsonb_agg(i.key) filter (where i.overridden), '[]'))
        from public.body_measurements i where i.user_id = t.user_id and i.profile_id = t.id)`,
    },
  },
  versions: {
    table: "outfit_versions", schema: schemaOf(versionSchema), max: 5000, noStamp: true,
    columns: { outfit_id: "text", label: "text", outfit: "jsonb", created_at: "timestamptz" },
  },
};
export const KINDS = Object.keys(ENTITIES) as Kind[];
export const isKind = (s: string): s is Kind => Object.hasOwn(ENTITIES, s);

const snake = (k: string) => (k === "pricePHP" ? "price_php" : k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`));
const camel = (k: string) => (k === "price_php" ? "pricePHP" : k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()));
const TIMES = ["createdAt", "updatedAt"];
/** Null when the record cannot be stored: wrong shape or an impossible time. */
export function encode(kind: Kind, input: unknown, userId: string): (Raw & { id: string; updated_at: string }) | null {
  const e = ENTITIES[kind], parsed = e.schema.safeParse(input);
  if (!parsed.success) return null;
  const r: Raw = { ...parsed.data };
  for (const k of TIMES) if (r[k] !== undefined) { const t = isoTime(r[k]); if (!t) return null; r[k] = t; }
  const row: Raw = Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), v]));
  row.updated_at ??= row.created_at;
  if (e.image) {
    const [column, field] = e.image, ref = r[field] as { kind: string; path?: string } | undefined;
    delete row[field];
    // An image that is still only in the browser is left out. Its owner uploads it first.
    if (e.pictures) {
      row.pictures = Object.entries(picturesOf("closet", parsed.data)).flatMap(([role, p]) => (role !== "main" && p.kind === "remote" && p.path.startsWith(`${userId}/`) ? [{ role, path: p.path }] : []));
      delete row.original; delete row.photos;
      for (const [k, v] of Object.entries(withoutPictures(parsed.data as unknown as ClosetItem))) row[snake(k)] = v;
    }
    row[column] = ref?.kind === "remote" && ref.path?.startsWith(`${userId}/`) ? ref.path : null;
  }
  return row as Raw & { id: string; updated_at: string };
}
export function decode(kind: Kind, row: Raw): Raw {
  const e = ENTITIES[kind], out: Raw = {};
  for (const [k, v] of Object.entries(row)) if (v !== null && k !== "user_id" && k !== "rev") out[camel(k)] = v;
  for (const k of TIMES) if (out[k]) out[k] = isoTime(out[k]);
  if (e.noStamp) delete out.updatedAt;
  if (e.image) {
    const [column, field] = e.image, path = out[camel(column)];
    delete out[camel(column)];
    if (path) out[field] = { kind: "remote", path };
    if (e.pictures) {
      const stored = (out.pictures ?? []) as { role: string; path: string }[];
      delete out.pictures;
      return withPictures("closet", out, { ...picturesOf("closet", out), ...Object.fromEntries(stored.map((p) => [p.role, { kind: "remote", path: p.path }])) });
    }
  }
  return e.fromRow ? e.fromRow(out) : out;
}
