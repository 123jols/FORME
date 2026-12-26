import { auth } from "@/server/auth";
import { dropTicket, hasTicket, typed } from "@/server/auth/ticket";
import { credentials } from "@/server/credentials";
import { openRoute } from "@/server/http";
import { HttpError, LIMITS, rateLimit } from "@/server/security";

export const POST = openRoute({ limit: "signIn" }, async ({ request, body, cookies }) => {
  const { email, password } = await body(credentials);
  await rateLimit(`signIn:account:${email.toLowerCase()}`, LIMITS.signIn);
  const r = await auth().signIn(request, email, password);
  // Told only by what this browser did, never by the account: anybody could sign up an address, sign in with it, and learn whether it was taken.
  if (!r.user && hasTicket(request, "typed", typed(email, password))) throw new HttpError(403, "unconfirmed", "Open the link in the mail we sent you first.");
  if (!r.user) throw new HttpError(401, "wrong_credentials", "That email and password do not match. If you have just signed up, open the link in the mail first.");
  cookies.push(...r.cookies, dropTicket(request, "signup"), dropTicket(request, "typed"));
  return { user: r.user };
});
