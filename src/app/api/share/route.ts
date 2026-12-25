import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { userRoute } from "@/server/http";
import { loadOne } from "@/server/library/store";
import { notFound } from "@/server/security";

const FIELDS = `id, kind, target_id as "targetId", expires_at as "expiresAt", revoked_at as "revokedAt", created_at as "createdAt"`;
export const GET = userRoute({}, async ({ db }) => ({ links: await db((q) => q(`select ${FIELDS} from public.share_links where user_id = auth.uid() order by created_at desc limit 200`)) }));
/** Answers with the token once. Only its hash is stored, so a lost link is replaced, not looked up. */
export const POST = userRoute({ limit: "social" }, async ({ body, db }) => {
  const { kind, id, days } = await body(z.object({ kind: z.enum(["look", "collection"]), id: z.string().min(1).max(120), days: z.number().int().min(1).max(90).default(14) }));
  const token = randomBytes(24).toString("base64url");
  const [link] = await db(async (q) => {
    if (!(await loadOne(q, kind === "look" ? "looks" : "collections", id))) throw notFound("Save it to your account first.");
    return q(`insert into public.share_links (user_id, token_hash, kind, target_id, expires_at) values (auth.uid(), $1, $2, $3, now() + make_interval(days => $4)) returning ${FIELDS}`,
      [createHash("sha256").update(token).digest("hex"), kind, id, days]);
  });
  return { ...link, token };
});
