import { z } from "zod";
import { json } from "@/server/db";
import { ids, userRoute } from "@/server/http";
import { storage } from "@/server/storage";

const SECONDS = 600;
/** Signed links for the person's own images: { paths } -> { urls: { path: link }, expiresIn }. Unknown paths are left out. */
export const POST = userRoute({ limit: "read" }, async ({ body, db }) => {
  const { paths } = await body(z.object({ paths: z.array(z.string().max(300)).max(200) }));
  const mine = await db((q) => q<{ path: string }>(`select path from public.media where user_id = auth.uid() and path in ${ids(1)}`, [json(paths)]));
  const urls = Object.fromEntries((await Promise.all(mine.map(async ({ path }) => [path, await storage().signedUrl(path, SECONDS)] as const))).filter((x) => x[1]));
  return { urls, expiresIn: SECONDS };
});
