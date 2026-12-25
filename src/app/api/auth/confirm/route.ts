import { z } from "zod";
import { auth } from "@/server/auth";
import { openRoute } from "@/server/http";

/** Target of the links in mails: ?token_hash=...&type=email|recovery */
export const GET = openRoute({ limit: "signIn" }, async ({ request, url, cookies }) => {
  const type = z.enum(["email", "recovery"]).parse(url.searchParams.get("type"));
  const r = await auth().confirm(request, z.string().min(10).max(500).parse(url.searchParams.get("token_hash")), type);
  cookies.push(...r.cookies);
  const to = !r.user ? "/profile?link=expired" : type === "recovery" ? "/profile?link=recovery" : "/profile?link=confirmed";
  return new Response(null, { status: 303, headers: { Location: to } });
});
