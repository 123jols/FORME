import { systemTx } from "@/server/db";
import { userRoute, uuid } from "@/server/http";
import { emptyTrash } from "@/server/media";
import { notFound } from "@/server/security";

/** Deletes one image for good. Records that used it lose the reference. */
export const DELETE = userRoute<{ id: string }>({}, async ({ params, user }) => {
  const gone = await systemTx((q) => q("delete from public.media where id = $1 and user_id = $2 returning id", [uuid(params.id), user.id]));
  if (!gone.length) throw notFound();
  await emptyTrash(user.id);
  return { ok: true };
});
