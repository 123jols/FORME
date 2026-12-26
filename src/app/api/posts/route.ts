import { json } from "@/server/db";
import { openRoute, userRoute } from "@/server/http";
import { publicOutfit, showable } from "@/server/public-look";
import { badRequest, HttpError, notFound, unauthorized } from "@/server/security";
import { newPost, readPosts, showPosts } from "@/server/social";

const PAGE = 24;
const VIEWS: Record<string, string> = {
  recent: "p.status = 'approved'",
  following: "p.status = 'approved' and p.user_id in (select f.followee_id from public.follows f where f.follower_id = auth.uid())",
  saved: "p.status = 'approved' and p.id in (select s.post_id from public.post_saves s where s.user_id = auth.uid())",
  mine: "p.user_id = auth.uid()",
};
/** ?view=recent|following|saved|mine, ?by=<handle>, ?after=<next from the last page>. An empty feed is an empty list. */
export const GET = openRoute({}, async ({ url, user, db }) => {
  const view = url.searchParams.get("view") ?? "recent", by = url.searchParams.get("by"), after = url.searchParams.get("after"), params: string[] = [];
  if (!Object.hasOwn(VIEWS, view)) throw badRequest();
  if (!user && view !== "recent") throw unauthorized();
  let where = VIEWS[view];
  if (by) { params.push(by.toLowerCase()); where += ` and a.handle = $${params.length}`; }
  if (after) {
    const [at, id] = after.split("_");
    if (!at || !id) throw badRequest();
    params.push(at, id);
    where += ` and (coalesce(p.published_at, p.created_at), p.id) < ($${params.length - 1}::text::timestamptz, $${params.length}::text::uuid)`;
  }
  const rows = await db((q) => readPosts(q, where, params, PAGE + 1)), page = rows.slice(0, PAGE);
  return { posts: await showPosts(page), next: rows.length > PAGE ? page[PAGE - 1].page : null };
});

/** Held until a moderator approves it. */
export const POST = userRoute({ limit: "social" }, async ({ body, db }) => {
  const p = await body(newPost, 512 * 1024);
  const rows = await db(async (q) => {
    const [me] = await q<{ is_public: boolean }>("select is_public from public.profiles where user_id = auth.uid()");
    if (!me?.is_public) throw new HttpError(409, "profile_private", "Set up your public profile before you share a look.");
    let image: string | null = null;
    if (p.mediaId) {
      image = (await q<{ path: string }>("select path from public.media where id = $1 and user_id = auth.uid() and kind = 'post'", [p.mediaId]))[0]?.path ?? null;
      if (!image) throw notFound("That image does not exist.");
    }
    const [{ id }] = await q<{ id: string }>(`insert into public.posts (user_id, kind, title, caption, outfit_id, outfit, image_path, closes_at) values (auth.uid(), $1, $2, $3, $4, $5::text::jsonb, $6, $7::text::timestamptz) returning id`,
      [p.kind, p.title, p.caption, p.lookId ?? null, p.outfit ? json(publicOutfit(showable(p.outfit))) : null, image, p.closesAt ?? null]);
    for (const [n, o] of (p.options ?? []).entries())
      await q("insert into public.poll_options (post_id, position, label, outfit) values ($1, $2, $3, $4::text::jsonb)", [id, n, o.label, json(publicOutfit(showable(o.outfit)))]);
    return readPosts(q, "p.id = $1", [id], 1);
  });
  return (await showPosts(rows))[0];
});
