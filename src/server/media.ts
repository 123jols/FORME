import { randomUUID } from "node:crypto";
import { z } from "zod";
import { json, systemTx, type Q } from "./db";
import { describe, HttpError, type CleanImage } from "./security";
import { storage } from "./storage";

export const mediaKind = z.enum(["thumb", "closet", "cover", "import", "render", "post"]);
export type MediaKind = z.infer<typeof mediaKind>;
export interface MediaRow { id: string; path: string; kind: MediaKind; mime: string; bytes: number; width: number; height: number }
const FIELDS = "id, path, kind, mime, bytes, width, height";
const QUOTA = { files: 5000, bytes: 1024 ** 3 };
/** Photos someone imported to copy an outfit are not needed for long. */
const IMPORT_HOURS = 24;

/** Stores an image that sanitizeImage has already cleaned. The same clientKey always gives the same row. */
export async function storeImage(userId: string, image: CleanImage, o: { kind: MediaKind; clientKey?: string }): Promise<MediaRow> {
  const twin = (q: Q) => q<MediaRow>(`select ${FIELDS} from public.media where user_id = $1 and client_key = $2`, [userId, o.clientKey ?? null]);
  const known = await systemTx(async (q) => {
    const [old] = o.clientKey ? await twin(q) : [];
    if (old) return old;
    const [use] = await q<{ n: number; b: number }>("select count(*)::int as n, coalesce(sum(bytes), 0)::float8 as b from public.media where user_id = $1", [userId]);
    if (use.n >= QUOTA.files || use.b + image.bytes.byteLength > QUOTA.bytes) throw new HttpError(413, "storage_full", "Your image storage is full. Delete some images first.");
    return null;
  });
  if (known) return known;
  const path = `${userId}/${o.kind}/${randomUUID()}.webp`;
  await storage().put(path, image.bytes, image.mime);
  try {
    const row = await systemTx(async (q) => {
      const [made] = await q<MediaRow>(
        `insert into public.media (user_id, path, kind, client_key, mime, bytes, width, height, expires_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, case when $3 = 'import' then now() + interval '${IMPORT_HOURS} hours' end) on conflict do nothing returning ${FIELDS}`,
        [userId, path, o.kind, o.clientKey ?? null, image.mime, image.bytes.byteLength, image.width, image.height]);
      return made ?? (await twin(q))[0];
    });
    if (row?.path !== path) await storage().remove([path]);
    if (!row) throw new Error("The image row was not written.");
    return row;
  } catch (e) { await storage().remove([path]).catch(() => {}); throw e; }
}

/** Empties the list of files whose rows are gone. Safe to call at any time; what fails is tried again by cron. */
export async function emptyTrash(owner?: string): Promise<number> {
  try {
    const list = await systemTx((q) => q<{ path: string }>("select path from app_private.media_trash where path like $1 order by created_at limit 500", [`${owner ?? ""}%`]));
    if (!list.length) return 0;
    const paths = list.map((r) => r.path);
    await storage().remove(paths);
    await systemTx((q) => q("delete from app_private.media_trash where path in (select jsonb_array_elements_text($1::text::jsonb))", [json(paths)]));
    return paths.length;
  } catch (e) { console.error(`Media trash: ${describe(e)}`); return 0; }
}
