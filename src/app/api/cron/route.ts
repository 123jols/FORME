import { upkeep } from "@/server/cron";
import { guard, isCronRequest, notFound } from "@/server/security";

export const maxDuration = 300;
/** Called once a day by Vercel with the CRON_SECRET. */
export const GET = guard({}, async (request) => {
  if (!isCronRequest(request)) throw notFound();
  return Response.json(await upkeep());
});
