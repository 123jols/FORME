import { z } from "zod";
import { auth } from "@/server/auth";
import { email, newPassword } from "@/server/credentials";
import { openRoute, userRoute } from "@/server/http";
import { HttpError } from "@/server/security";

/** Asks for a mail with a reset link. The answer never says whether the address has an account. */
export const POST = openRoute({ limit: "signUp" }, async ({ request, body, cookies }) => {
  const { email: to } = await body(z.object({ email }));
  cookies.push(...(await auth().requestReset(request, to)));
  return { ok: true };
});
/** Sets a new password and ends every other session. `current` may be missing only right after a recovery link. */
export const PUT = userRoute({ limit: "signIn" }, async ({ request, user, body, cookies }) => {
  const { current, next } = await body(z.object({ current: z.string().max(200).optional(), next: newPassword }));
  const allowed = current === undefined ? user.recovering === true : await auth().checkPassword(user, current);
  if (!allowed) throw new HttpError(403, "wrong_password", "The current password is not right.");
  cookies.push(...(await auth().changePassword(request, user, next)));
  return { ok: true };
});
