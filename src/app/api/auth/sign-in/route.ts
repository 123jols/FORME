import { auth } from "@/server/auth";
import { credentials } from "@/server/credentials";
import { openRoute } from "@/server/http";
import { HttpError, LIMITS, rateLimit } from "@/server/security";

export const POST = openRoute({ limit: "signIn" }, async ({ request, body, cookies }) => {
  const { email, password } = await body(credentials);
  await rateLimit(`signIn:account:${email.toLowerCase()}`, LIMITS.signIn);
  const r = await auth().signIn(request, email, password);
  if (r.needsConfirmation) throw new HttpError(403, "unconfirmed", "Open the link in the mail we sent you first.");
  if (!r.user) throw new HttpError(401, "wrong_credentials", "That email and password do not match.");
  cookies.push(...r.cookies);
  return { user: r.user };
});
