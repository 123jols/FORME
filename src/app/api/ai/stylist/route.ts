import { claudeStatus } from "@/ai/server/claude";
import { styleWithClaude } from "@/ai/server/style";
import { stylistInput } from "@/ai/stylist/exchange";
import { guard, LIMITS, rateLimit, readJson, unavailable } from "@/server/security";

export const maxDuration = 90;
export const POST = guard({ limit: "ai" }, async (request) => {
  const status = claudeStatus();
  if (!status.available) throw unavailable(status.reason);
  const input = await readJson(request, stylistInput, 128 * 1024);
  await rateLimit("ai:everyone", LIMITS.aiTotal);
  return Response.json(await styleWithClaude(input, request.signal));
});
