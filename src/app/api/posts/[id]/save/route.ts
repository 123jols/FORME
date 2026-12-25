import { userRoute, uuid } from "@/server/http";

type P = { id: string };
export const PUT = userRoute<P>({ limit: "social" }, async ({ params, db }) => {
  await db((q) => q("insert into public.post_saves (post_id, user_id) values ($1, auth.uid()) on conflict do nothing", [uuid(params.id)]));
});
export const DELETE = userRoute<P>({}, async ({ params, db }) => {
  await db((q) => q("delete from public.post_saves where post_id = $1 and user_id = auth.uid()", [uuid(params.id)]));
});
