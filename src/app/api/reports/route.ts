import { z } from "zod";
import { userRoute } from "@/server/http";
import { visibleText } from "@/server/social";

const input = z.object({
  target: z.enum(["post", "comment", "profile"]), id: z.uuid(), reason: z.enum(["spam", "harassment", "nudity", "hate", "privacy", "copyright", "other"]), details: visibleText(1000).default(""),
});
/** Repeating a report changes nothing. */
export const POST = userRoute({ limit: "report" }, async ({ body, db }) => {
  const r = await body(input);
  await db((q) => q(`insert into public.reports (reporter_id, ${r.target}_id, reason, details) values (auth.uid(), $1, $2, $3) on conflict do nothing`, [r.id, r.reason, r.details]));
});
