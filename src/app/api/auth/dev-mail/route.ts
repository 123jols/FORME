import { readMail } from "@/server/auth/outbox";
import { email } from "@/server/credentials";
import { backendMode } from "@/server/config";
import { guard, notFound } from "@/server/security";

/** Development only: the mails that local accounts would have sent to ?email=. Does not exist in a production build, on Vercel or beside Supabase. */
export const GET = guard({}, async (request) => {
  if (process.env.NODE_ENV === "production" || process.env.VERCEL || backendMode() !== "local") throw notFound();
  return Response.json({ mails: await readMail(email.parse(new URL(request.url).searchParams.get("email"))) });
});
