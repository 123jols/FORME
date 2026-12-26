import { z } from "zod";
import { auth } from "@/server/auth";
import { AFTER } from "@/server/auth/pages";
import { dropTicket, giveTicket, hasTicket } from "@/server/auth/ticket";
import { openRoute } from "@/server/http";

/** Target of the links in mails: ?token_hash=...&type=email|recovery */
export const GET = openRoute({ limit: "signIn" }, async ({ request, url, cookies }) => {
  const type = z.enum(["email", "recovery"]).parse(url.searchParams.get("type"));
  const r = await auth().confirm(request, z.string().min(10).max(500).parse(url.searchParams.get("token_hash")), type, (email) => hasTicket(request, "signup", email));
  cookies.push(...r.cookies);
  // Signed in, but without a password that counts.
  const choose = !!r.user && r.cookies.length > 0 && (type === "recovery" || !!r.choose);
  if (r.user && type === "email") cookies.push(dropTicket(request, "signup"));
  if (r.user && choose) cookies.push(giveTicket(request, "recovery", r.user.id));
  const to = r.other ? AFTER.other : !r.user ? AFTER.expired : choose ? AFTER.recovery : r.cookies.length ? AFTER.here : AFTER.elsewhere;
  return new Response(null, { status: 303, headers: { Location: to } });
});
