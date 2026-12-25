import { z } from "zod";
import { lookUpTikTok } from "@/ai/tiktok/server";
import { guard, readJson } from "@/server/security";

export const POST = guard({ limit: "importLink" }, async (request) => {
  const { url } = await readJson(request, z.object({ url: z.string().max(2000) }), 4096);
  return Response.json(await lookUpTikTok(url, { signal: request.signal }));
});
