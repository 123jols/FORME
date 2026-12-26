import { auth } from "@/server/auth";
import { backendMode } from "@/server/config";
import { withUser } from "@/server/db";
import { guard, HttpError } from "@/server/security";

/** Tells the page who is signed in, and whether this server has accounts at all. Never an error for a guest. */
export const GET = guard({}, async (request) => {
  const signedIn = request.headers.has("cookie");
  let mode;
  try { mode = backendMode(); } catch (e) {
    if (!(e instanceof HttpError)) throw e;
    return Response.json({ available: false, reason: e.message, user: null });
  }
  const services = await auth().services();
  if (!signedIn) return Response.json({ available: true, mode, services, user: null });
  const { user, cookies } = await auth().current(request), headers = new Headers();
  for (const c of cookies) headers.append("Set-Cookie", c);
  const [row] = user ? await withUser(user.id, (q) => q<{ moderator: boolean; name: string }>("select app_private.is_moderator() as moderator, display_name as name from public.profiles where user_id = auth.uid()")) : [];
  return Response.json({ available: true, mode, services, user: user && { ...user, name: row?.name ?? "", moderator: row?.moderator ?? false } }, { headers });
});
