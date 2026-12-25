import { userRoute, uuid } from "@/server/http";
import { notFound } from "@/server/security";

/** The policy allows the author of the comment and the author of the post. */
export const DELETE = userRoute<{ id: string }>({}, async ({ params, db }) => {
  const gone = await db((q) => q("delete from public.comments where id = $1 returning id", [uuid(params.id)]));
  if (!gone.length) throw notFound();
});
