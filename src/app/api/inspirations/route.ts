import { z } from "zod";
import { json } from "@/server/db";
import { userRoute } from "@/server/http";

const FIELDS = `id, source, url, creator, description, media_id as "mediaId", job_id as "jobId", detected, outfit_id as "outfitId", created_at as "createdAt"`;
const input = z.object({
  source: z.enum(["link", "upload", "camera", "video", "text"]), url: z.url({ protocol: /^https$/ }).max(2000).optional(), creator: z.string().max(300).optional(),
  description: z.string().max(4000).optional(), mediaId: z.uuid().optional(), jobId: z.uuid().optional(), outfitId: z.string().max(120).optional(), detected: z.array(z.looseObject({})).max(40).default([]),
});
export const GET = userRoute({}, async ({ db }) => ({ imports: await db((q) => q(`select ${FIELDS} from public.inspiration_imports where user_id = auth.uid() order by created_at desc limit 200`)) }));
export const POST = userRoute({}, async ({ body, db }) => {
  const i = await body(input);
  const [row] = await db((q) => q(`insert into public.inspiration_imports (user_id, source, url, creator, description, media_id, job_id, outfit_id, detected)
    values (auth.uid(), $1, $2, $3, $4, $5, $6, $7, $8::text::jsonb) returning ${FIELDS}`,
    [i.source, i.url ?? null, i.creator ?? null, i.description ?? null, i.mediaId ?? null, i.jobId ?? null, i.outfitId ?? null, json(i.detected)]));
  return row;
});
