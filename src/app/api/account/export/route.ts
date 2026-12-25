import { exportZip } from "@/server/export";
import { userRoute } from "@/server/http";

/** A ZIP with data.json and every image. */
export const GET = userRoute({ limit: "account" }, async ({ user }) =>
  new Response(await exportZip(user), { headers: { "Content-Type": "application/zip", "Content-Disposition": 'attachment; filename="forme-export.zip"' } }));
