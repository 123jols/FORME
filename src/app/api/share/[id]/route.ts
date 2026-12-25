import { userRoute, uuid } from "@/server/http";
import { notFound } from "@/server/security";

/** Revokes the link at once. */
export const DELETE = userRoute<{ id: string }>({}, async ({ params, db }) => {
  const done = await db((q) => q("update public.share_links set revoked_at = coalesce(revoked_at, now()) where id = $1 and user_id = auth.uid() returning id", [uuid(params.id)]));
  if (!done.length) throw notFound();
});
