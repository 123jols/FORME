import { openRoute } from "@/server/http";
import { openShare } from "@/server/share";

export const GET = openRoute<{ token: string }>({ limit: "shareView" }, async ({ params }) => openShare(params.token));
