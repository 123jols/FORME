import { userRoute } from "@/server/http";
import { isKind } from "@/server/library/entities";
import { load } from "@/server/library/store";
import { notFound } from "@/server/security";

/** Earlier copies: named versions of a look, and whatever lost when the same record was edited in two places. */
export const GET = userRoute<{ kind: string; id: string }>({}, async ({ params: { kind, id }, db }) => {
  if (!isKind(kind)) throw notFound();
  return db(async (q) => ({
    versions: kind === "looks" ? (await load(q, "versions", "t.outfit_id = $1", [id])).map((r) => r.record)
      : await q(`select data as record, record_at as "createdAt" from public.record_versions where user_id = auth.uid() and kind = $1 and record_id = $2 order by record_at desc`, [kind, id]),
  }));
});
