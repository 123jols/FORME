import { openRoute } from "@/server/http";
import { findPerson } from "@/server/social";

export const GET = openRoute<{ who: string }>({}, ({ params, user, db }) => db(async (q) => {
  const p = await findPerson(q, params.who);
  const [n] = await q<{ followers: number; following: number }>("select followers, following from app_private.follow_counts($1)", [p.user_id]);
  const [f] = user ? await q<{ yes: boolean }>("select exists (select 1 from public.follows where follower_id = auth.uid() and followee_id = $1) as yes", [p.user_id]) : [];
  return { id: p.user_id, handle: p.handle, name: p.display_name || p.handle, bio: p.bio, followers: n?.followers ?? 0, following: n?.following ?? 0, followed: f?.yes ?? false };
}));
