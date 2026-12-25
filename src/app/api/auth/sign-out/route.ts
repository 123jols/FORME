import { auth } from "@/server/auth";
import { openRoute } from "@/server/http";

export const POST = openRoute({}, async ({ request, cookies }) => {
  const out = await auth().signOut(request);
  cookies.splice(0, cookies.length, ...out);
  return { ok: true };
});
