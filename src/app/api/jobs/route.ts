import { openRoute } from "@/server/http";
import { jobOwner, listJobs } from "@/server/jobs";

export const GET = openRoute({}, async ({ request, user }) => ({ jobs: await listJobs(jobOwner(request, user).owner) }));
