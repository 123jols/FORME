import { analyzeWithClaude } from "@/ai/server/analyze";
import { claudeStatus } from "@/ai/server/claude";
import { badRequest, guard, LIMITS, rateLimit, readImage, unavailable } from "@/server/security";

export const maxDuration = 90;
/** One photo in, garments out. The photo is cleaned, sent on, and forgotten. Handled in the request, because photos must not enter the job table. */
export const POST = guard({ limit: "ai" }, async (request) => {
  const status = claudeStatus();
  if (!status.available) throw unavailable(status.reason);
  if (request.headers.get("x-photo-consent") !== "yes") throw badRequest("Agree to sending the photo first.");
  const photo = await readImage(request);
  await rateLimit("ai:everyone", LIMITS.aiTotal);
  return Response.json({ garments: await analyzeWithClaude(photo.bytes, request.signal) });
});
