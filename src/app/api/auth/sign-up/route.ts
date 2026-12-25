import { auth } from "@/server/auth";
import { newCredentials } from "@/server/credentials";
import { openRoute } from "@/server/http";

export const POST = openRoute({ limit: "signUp" }, async ({ request, body, cookies }) => {
  const { email, password } = await body(newCredentials);
  const r = await auth().signUp(request, email, password);
  cookies.push(...r.cookies);
  return { user: r.user, needsConfirmation: r.needsConfirmation ?? false };
});
