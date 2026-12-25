import { z } from "zod";
import { userRoute, uuid } from "@/server/http";
import { mediaKind, storeImage } from "@/server/media";
import { readImage } from "@/server/security";
import { storage } from "@/server/storage";

/** The image is the body or the form field "file". Query: kind, and key (the browser's own id, which makes repeats harmless). For renders also outfitId and jobId. */
export const POST = userRoute({ limit: "upload" }, async ({ request, url, user, db }) => {
  const text = (k: string) => url.searchParams.get(k) || undefined;
  const o = z.object({ kind: mediaKind, key: z.string().max(120).optional(), outfitId: z.string().max(120).optional() }).parse({ kind: text("kind"), key: text("key"), outfitId: text("outfitId") });
  const jobId = text("jobId") && uuid(text("jobId")!);
  const row = await storeImage(user.id, await readImage(request), { kind: o.kind, clientKey: o.key });
  if (o.kind === "render") {
    await db((q) => q("insert into public.rendered_images (user_id, media_id, job_id, outfit_id) values (auth.uid(), $1, $2, $3) on conflict do nothing", [row.id, jobId ?? null, o.outfitId ?? null]));
  }
  return { ...row, url: await storage().signedUrl(row.path, 600) };
});
export const GET = userRoute({}, async ({ db }) =>
  ({ images: await db((q) => q(`select id, path, kind, bytes, width, height, expires_at as "expiresAt", created_at as "createdAt" from public.media where user_id = auth.uid() order by created_at desc limit 5000`)) }));
