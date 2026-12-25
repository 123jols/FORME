import { z } from "zod";
import { userRoute } from "@/server/http";
import { visibleText } from "@/server/social";
import type { Q } from "@/server/db";

const read = async (q: Q) => (await q(`select handle, display_name as "displayName", bio, is_public as "isPublic", review_status as "reviewStatus", f.followers, f.following
  from public.profiles p, app_private.follow_counts(p.user_id) f where p.user_id = auth.uid()`))[0];
const input = z.object({
  handle: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/).nullable(), displayName: visibleText(60), bio: visibleText(300), isPublic: z.boolean(),
}).partial();

/** The public identity. Private until isPublic is set, and visible to others only after a moderator approved it. */
export const GET = userRoute({}, ({ db }) => db(read));
export const PATCH = userRoute({}, async ({ body, db }) => {
  const p = await body(input), columns = { handle: p.handle, display_name: p.displayName, bio: p.bio, is_public: p.isPublic };
  const set = Object.entries(columns).filter((e): e is [string, string | boolean | null] => e[1] !== undefined);
  return db(async (q) => {
    if (set.length) await q(`update public.profiles set ${set.map(([k], n) => `${k} = $${n + 1}`).join(", ")} where user_id = auth.uid()`, set.map((e) => e[1]));
    return read(q);
  });
});
