import { z } from "zod";
import { userRoute, uuid } from "@/server/http";
import { notFound } from "@/server/security";
import { readPosts, showPosts } from "@/server/social";

/** One vote per person, which can be moved until the poll closes. */
export const PUT = userRoute<{ id: string }>({ limit: "social" }, async ({ params, body, db }) => {
  const { optionId } = await body(z.object({ optionId: z.uuid() }));
  const rows = await db(async (q) => {
    const id = uuid(params.id);
    const moved = await q("update public.poll_votes set option_id = $2 where post_id = $1 and user_id = auth.uid() returning post_id", [id, optionId]);
    if (!moved.length) await q("insert into public.poll_votes (post_id, user_id, option_id) values ($1, auth.uid(), $2)", [id, optionId]);
    return readPosts(q, "p.id = $1", [id], 1);
  });
  if (!rows.length) throw notFound();
  return (await showPosts(rows))[0];
});
