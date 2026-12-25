import { z } from "zod";
import { openRoute, userRoute, uuid } from "@/server/http";
import { notFound } from "@/server/security";
import { readPosts, showPosts, visibleText } from "@/server/social";

type P = { id: string };
export const GET = openRoute<P>({}, async ({ params, db }) => {
  const [post] = await showPosts(await db((q) => readPosts(q, "p.id = $1", [uuid(params.id)], 1)));
  if (!post) throw notFound();
  return post;
});
/** Changing an approved post sends it back to the queue. */
export const PATCH = userRoute<P>({ limit: "social" }, async ({ params, body, db }) => {
  const { title, caption } = await body(z.object({ title: visibleText(120).min(1), caption: visibleText(1000) }));
  const rows = await db(async (q) => {
    await q("update public.posts set title = $2, caption = $3 where id = $1 and user_id = auth.uid()", [uuid(params.id), title, caption]);
    return readPosts(q, "p.id = $1 and p.user_id = auth.uid()", [params.id], 1);
  });
  if (!rows.length) throw notFound();
  return (await showPosts(rows))[0];
});
export const DELETE = userRoute<P>({}, async ({ params, db }) => {
  const gone = await db((q) => q("delete from public.posts where id = $1 and user_id = auth.uid() returning id", [uuid(params.id)]));
  if (!gone.length) throw notFound();
});
