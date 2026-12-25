import { z } from "zod";
import { userRoute } from "@/server/http";
import { isKind, type Kind } from "@/server/library/entities";
import { lock } from "@/server/library/sync";
import { loadOne, remove, save } from "@/server/library/store";
import { badRequest, notFound } from "@/server/security";

type P = { kind: string; id: string };
const kindOf = (s: string): Kind => { if (!isKind(s)) throw notFound(); return s; };

export const GET = userRoute<P>({}, async ({ params, db }) => {
  const record = await db((q) => loadOne(q, kindOf(params.kind), params.id));
  if (!record) throw notFound();
  return { record };
});
/** Creates or replaces. `saved` is false when the stored copy is newer; `record` is always what is stored now. */
export const PUT = userRoute<P>({}, async ({ params, user, body, db }) => {
  const kind = kindOf(params.kind), record = await body(z.looseObject({ id: z.literal(params.id) }));
  return db(async (q) => {
    await lock(q);
    const r = await save(q, user.id, kind, [record]);
    if (r.rejected.length) throw badRequest("That record is not complete.");
    return { saved: r.saved.length > 0, record: await loadOne(q, kind, params.id) };
  });
});
export const DELETE = userRoute<P>({}, async ({ params, db }) => {
  const kind = kindOf(params.kind);
  await db(async (q) => {
    await lock(q);
    const old = await loadOne(q, kind, params.id);
    if (!old) throw notFound();
    const last = ("updatedAt" in old && old.updatedAt) || ("createdAt" in old && old.createdAt) || "";
    const now = new Date().toISOString();
    await remove(q, { [params.id]: last > now ? last : now });
  });
  return { ok: true };
});
