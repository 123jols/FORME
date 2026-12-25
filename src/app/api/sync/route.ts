import { syncRequestSchema } from "@/lib/sync/protocol";
import { userRoute } from "@/server/http";
import { sync } from "@/server/library/sync";

export const POST = userRoute({ limit: "sync" }, async ({ user, body, db }) => {
  const request = await body(syncRequestSchema, 4 * 1024 * 1024);
  return db((q) => sync(q, user.id, request));
});
