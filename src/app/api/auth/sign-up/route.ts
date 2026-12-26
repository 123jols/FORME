import { auth } from "@/server/auth";
import { giveTicket } from "@/server/auth/ticket";
import { newCredentials } from "@/server/credentials";
import { systemTx } from "@/server/db";
import { openRoute } from "@/server/http";
import { LIMITS, rateLimit } from "@/server/security";

/** The answer is the same whether or not the address has an account. What is new is said in the mail. */
export const POST = openRoute({ limit: "signUp" }, async ({ request, body, cookies }) => {
  const { email, password, name } = await body(newCredentials);
  await rateLimit(`mail:${email.toLowerCase()}`, LIMITS.signUp);
  const r = await auth().signUp(request, email, password), id = r.user?.id ?? r.madeId;
  if (name && id) await systemTx((q) => q("update public.profiles set display_name = $2 where user_id = $1 and display_name = ''", [id, name]));
  // So that the link in the mail signs in here, and only here.
  cookies.push(...r.cookies, giveTicket(request, "signup", email));
  return { user: r.user, needsConfirmation: r.needsConfirmation ?? false };
});
