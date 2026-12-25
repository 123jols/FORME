import { userRoute, uuid } from "@/server/http";

type P = { id: string };
/** Neither side sees the other any more, and follows end both ways. */
export const PUT = userRoute<P>({ limit: "social" }, async ({ params, db }) => {
  await db((q) => q("insert into public.blocks (blocker_id, blocked_id) values (auth.uid(), $1) on conflict do nothing", [uuid(params.id)]));
});
export const DELETE = userRoute<P>({}, async ({ params, db }) => {
  await db((q) => q("delete from public.blocks where blocker_id = auth.uid() and blocked_id = $1", [uuid(params.id)]));
});
