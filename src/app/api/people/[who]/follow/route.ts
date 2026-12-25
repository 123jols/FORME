import { userRoute } from "@/server/http";
import { findPerson } from "@/server/social";

type P = { who: string };
export const PUT = userRoute<P>({ limit: "social" }, ({ params, db }) => db(async (q) => {
  await q("insert into public.follows (follower_id, followee_id) values (auth.uid(), $1) on conflict do nothing", [(await findPerson(q, params.who)).user_id]);
}));
export const DELETE = userRoute<P>({}, ({ params, db }) => db(async (q) => {
  await q("delete from public.follows where follower_id = auth.uid() and followee_id = $1", [(await findPerson(q, params.who)).user_id]);
}));
