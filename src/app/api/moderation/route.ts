import { z } from "zod";
import type { Q } from "@/server/db";
import { userRoute } from "@/server/http";
import { notFound } from "@/server/security";
import { readPosts, showPosts, visibleText } from "@/server/social";

async function moderatorsOnly(q: Q): Promise<void> {
  if (!(await q<{ yes: boolean }>("select app_private.is_moderator() as yes"))[0].yes) throw notFound();
}
export const GET = userRoute({}, async ({ db }) => {
  const { posts, ...rest } = await db(async (q) => {
    await moderatorsOnly(q);
    return {
      posts: await readPosts(q, "p.status = 'pending'", [], 50, "p.created_at"),
      comments: await q(`select c.id, c.post_id as "postId", c.body, p.title as "postTitle", a.handle, a.display_name as name from public.comments c
        join public.posts p on p.id = c.post_id left join public.profiles a on a.user_id = c.user_id where c.status = 'pending' order by c.created_at limit 100`),
      profiles: await q(`select user_id as id, handle, display_name as name, bio from public.profiles where is_public and review_status = 'pending' order by updated_at limit 100`),
      reports: await q(`select r.id, r.post_id as "postId", r.comment_id as "commentId", r.profile_id as "profileId", r.reason, r.details, coalesce(p.title, c.body, concat_ws(' ', a.display_name, '@' || a.handle, a.bio)) as about
        from public.reports r left join public.posts p on p.id = r.post_id left join public.comments c on c.id = r.comment_id left join public.profiles a on a.user_id = r.profile_id
        where r.status = 'open' order by r.created_at limit 100`),
    };
  });
  return { posts: await showPosts(posts), ...rest };
});
/** approve, reject or hide a post, comment or profile; dismiss a report. */
export const POST = userRoute({}, async ({ body, db }) => {
  const m = await body(z.object({
    target: z.enum(["post", "comment", "profile", "report"]), id: z.uuid(), action: z.enum(["approve", "reject", "hide", "dismiss"]), note: visibleText(1000).optional(),
  }).refine((x) => (x.target === "report") === (x.action === "dismiss")));
  const done = await db(async (q) => {
    await moderatorsOnly(q);
    return (await q<{ ok: boolean }>("select app_private.moderate($1, $2, $3, $4) as ok", [m.target, m.id, m.action, m.note ?? null]))[0].ok;
  });
  if (!done) throw notFound();
});
