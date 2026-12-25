import { userRoute } from "@/server/http";
import { isKind } from "@/server/library/entities";
import { load } from "@/server/library/store";
import { notFound } from "@/server/security";

/** looks, collections, closet, wishlist, calendar, wears, profiles or versions */
export const GET = userRoute<{ kind: string }>({}, async ({ params: { kind }, db }) => {
  if (!isKind(kind)) throw notFound();
  return { records: (await db((q) => load(q, kind))).map((r) => r.record) };
});
