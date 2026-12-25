import { openRoute, uuid } from "@/server/http";
import { cancelJob, jobOwner, nudge, retryJob } from "@/server/jobs";

type P = { id: string };
export const maxDuration = 60;
export const GET = openRoute<P>({}, ({ request, user, params }) => nudge(jobOwner(request, user).owner, uuid(params.id)));
/** Cancel */
export const DELETE = openRoute<P>({}, ({ request, user, params }) => cancelJob(jobOwner(request, user).owner, uuid(params.id)));
/** Try a failed job again */
export const POST = openRoute<P>({ limit: "ai" }, ({ request, user, params }) => retryJob(jobOwner(request, user).owner, uuid(params.id)));
