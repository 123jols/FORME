import { connection } from "next/server";
import { claudeStatus } from "@/ai/server/claude";
import { guard } from "@/server/security";

/** Whether the optional AI service is connected. Never says anything about the key itself. */
export const GET = guard({}, async () => { await connection(); return Response.json({ claude: claudeStatus() }); });
