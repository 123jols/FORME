import { z } from "zod";
import { auth } from "@/server/auth";
import { giveTicket } from "@/server/auth/ticket";
import { email } from "@/server/credentials";
import { openRoute } from "@/server/http";
import { LIMITS, rateLimit } from "@/server/security";

/** Sends the confirmation mail again. The answer never says whether there was anything to send. */
export const POST = openRoute({ limit: "signUp" }, async ({ request, body, cookies }) => {
  const { email: to } = await body(z.object({ email }));
  await rateLimit(`mail:${to.toLowerCase()}`, LIMITS.signUp);
  await auth().resend(request, to);
  cookies.push(giveTicket(request, "signup", to));
  return { ok: true };
});
