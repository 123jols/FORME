import { userRoute } from "@/server/http";

export const GET = userRoute({}, async ({ db }) => db(async (q) => ({
  unread: (await q<{ n: number }>("select count(*)::int as n from public.notifications where user_id = auth.uid() and read_at is null"))[0].n,
  notifications: await q(`select n.id, n.kind, n.post_id as "postId", n.comment_id as "commentId", n.read_at is not null as read, n.created_at as at, a.handle, a.display_name as name
    from public.notifications n left join public.profiles a on a.user_id = n.actor_id where n.user_id = auth.uid() order by n.created_at desc limit 100`),
})));
/** Marks everything as read. */
export const PATCH = userRoute({}, async ({ db }) => { await db((q) => q("update public.notifications set read_at = now() where user_id = auth.uid() and read_at is null")); });
