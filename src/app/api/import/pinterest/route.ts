import { z } from "zod";
import { guard, readJson } from "@/server/security";
import { lookUpPin } from "@/server/shop/pinterest";

export const POST = guard({ limit: "importLink" }, async (request) => {
  const { url } = await readJson(request, z.object({ url: z.string().max(2000) }), 4096);
  return Response.json(await lookUpPin(url, { signal: request.signal }));
});
