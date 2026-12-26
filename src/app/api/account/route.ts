import { z } from "zod";
import { auth } from "@/server/auth";
import { userRoute } from "@/server/http";
import { emptyTrash } from "@/server/media";
import { HttpError } from "@/server/security";

/** Deletes the account, every row that belongs to it and every image. There is no way back. */
export const DELETE = userRoute({ limit: "account" }, async ({ request, user, body, cookies }) => {
  const { password } = await body(z.object({ password: z.string().max(200).default("") }));
  // An account without a password proves itself by having just signed in again.
  if (!(password === "" ? user.fresh : await auth().checkPassword(user, password))) throw new HttpError(403, "wrong_password", "That password is not right.");
  await auth().deleteUser(user);
  await emptyTrash(user.id);
  cookies.push(...(await auth().signOut(request).catch(() => [])));
  return { ok: true };
});
