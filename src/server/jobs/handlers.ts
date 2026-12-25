import type { JobHandler } from "./index";

/**
 * One line per kind of job, loaded only when it runs: `"analyze-outfit": async () => (await import("@/ai/server/analyze")).handler`.
 * The cron route needs this list, because it runs in a process where no other route was loaded.
 */
export const HANDLERS: Record<string, () => Promise<JobHandler>> = {};
