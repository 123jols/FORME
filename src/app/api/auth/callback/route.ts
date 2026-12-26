import { auth } from "@/server/auth";
import { AFTER } from "@/server/auth/pages";
import { openRoute } from "@/server/http";

/** Where Google or Apple send the person back to. The code only works together with a cookie of the browser that started. */
export const GET = openRoute({ limit: "signIn" }, async ({ request, url, cookies }) => {
  const code = url.searchParams.get("code") ?? "";
  const r = code && code.length < 500 ? await auth().finishService(request, code) : { user: null, cookies: [] };
  cookies.push(...r.cookies);
  return new Response(null, { status: 303, headers: { Location: r.user ? AFTER.service : AFTER.serviceFailed } });
});
