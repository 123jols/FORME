import { z } from "zod";
import { openRoute, userRoute, uuid } from "@/server/http";
import { visibleText } from "@/server/social";

type P = { id: string };
const FIELDS = `c.id, c.body, c.status, c.created_at as at, c.user_id as "authorId", a.handle, a.display_name as name, coalesce(c.user_id = auth.uid(), false) as mine`;
export const GET = openRoute<P>({}, async ({ params, db }) => ({
  comments: await db((q) => q(`select ${FIELDS} from public.comments c left join public.profiles a on a.user_id = c.user_id where c.post_id = $1 order by c.created_at limit 200`, [uuid(params.id)])),
}));
/** Only its author sees it until a moderator approves it. */
export const POST = userRoute<P>({ limit: "social" }, async ({ params, body, db }) => {
  const { text } = await body(z.object({ text: visibleText(1000).min(1) }));
  const [row] = await db(async (q) => {
    const [{ id }] = await q<{ id: string }>("insert into public.comments (post_id, user_id, body) values ($1, auth.uid(), $2) returning id", [uuid(params.id), text]);
    return q(`select ${FIELDS} from public.comments c left join public.profiles a on a.user_id = c.user_id where c.id = $1`, [id]);
  });
  return row;
});
