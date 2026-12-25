import { userRoute, uuid } from "@/server/http";
import { notFound } from "@/server/security";

export const DELETE = userRoute<{ id: string }>({}, async ({ params, db }) => {
  const gone = await db((q) => q("delete from public.inspiration_imports where user_id = auth.uid() and id = $1 returning id", [uuid(params.id)]));
  if (!gone.length) throw notFound();
  return { ok: true };
});
