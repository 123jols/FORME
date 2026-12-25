import { z } from "zod";
import { guard, readJson } from "@/server/security";
import { lookUpProduct } from "@/server/shop";

/** Longer than the deadline of the lookup itself. */
export const maxDuration = 30;
/** { text } -> ShopLinkAnswer. Works without an account; nothing is stored. */
export const POST = guard({ limit: "importLink" }, async (request) => {
  const { text } = await readJson(request, z.object({ text: z.string().max(8000) }), 40_000);
  return Response.json(await lookUpProduct(text, { signal: request.signal }));
});
