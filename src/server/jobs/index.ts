/**
 * Background jobs on Postgres. A route calls enqueue() and answers at once; the job runs after the response, and the cron route
 * picks up whatever was lost. Handlers are listed in ./handlers.ts.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { after } from "next/server";
import type { Job, JobState } from "@/contracts";
import type { SessionUser } from "../auth";
import { json, systemTx, type Row } from "../db";
import { describe, HttpError, notFound } from "../security";
import { HANDLERS } from "./handlers";

/** States a handler may report while it works. */
export type WorkingState = Exclude<JobState, "queued" | "completed" | "failed" | "cancelled">;
export interface JobContext {
  id: string; /** As given to enqueue. Validate it. */ input: unknown; userId: string | null; attempt: number;
  /** Aborted on cancel and on timeout. Pass it to every fetch. */ signal: AbortSignal;
  /** Progress only when it is really measured, 0..1. */ setState(state: WorkingState, progress?: number | null): Promise<void>;
}
export interface JobHandler { run(c: JobContext): Promise<unknown> }
/** An error whose message is shown to the person. Pass retry = true when trying again can help. */
export class JobError extends Error { constructor(message: string, readonly retry = false) { super(message); this.name = "JobError"; } }

export type JobOwner = { userId: string } | { guestKey: string };
const FINAL = "('completed','failed','cancelled')";
const FIELDS = "id, kind, state, progress, result, error, provider, created_at, updated_at";
const RELEASE = "lock_token = null, locked_until = null";
const iso = (v: unknown) => new Date(v as string | Date).toISOString();
const toJob = (r: Row): Job => ({
  id: String(r.id), kind: String(r.kind), state: r.state as JobState, progress: r.progress as number | null, provider: String(r.provider), createdAt: iso(r.created_at), updatedAt: iso(r.updated_at),
  ...(r.result !== null ? { result: r.result } : {}), ...(r.error !== null ? { error: String(r.error) } : {}),
});
/** SQL condition for the owner; its value is $1. */
const owned = (o: JobOwner): [string, string] => ("userId" in o ? ["user_id = $1::uuid", o.userId] : ["guest_key = $1", o.guestKey]);

const GUEST = "forme_guest";
/** Who a job belongs to. Visitors get a random cookie, and only its hash is stored. Push `cookies` onto the response. */
export function jobOwner(request: Request, user: SessionUser | null): { owner: JobOwner; cookies: string[] } {
  if (user) return { owner: { userId: user.id }, cookies: [] };
  const found = new RegExp(`(?:^|;\\s*)${GUEST}=([\\w-]{43})(?:;|$)`).exec(request.headers.get("cookie") ?? "")?.[1];
  const token = found ?? randomBytes(32).toString("base64url"), secure = new URL(request.url).protocol === "https:";
  return {
    owner: { guestKey: createHash("sha256").update(token).digest("hex") },
    cookies: found ? [] : [`${GUEST}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${secure ? "; Secure" : ""}`],
  };
}

export interface NewJob { owner: JobOwner; kind: string; provider: string; input: unknown; timeoutSec?: number; maxAttempts?: number }
export async function enqueue(j: NewJob): Promise<Job> {
  const [where, key] = owned(j.owner), [column, cast] = "userId" in j.owner ? ["user_id", "::uuid"] : ["guest_key", ""];
  const job = await systemTx(async (q) => {
    const [{ n }] = await q<{ n: number }>(`select count(*)::int as n from public.generation_jobs where ${where} and state not in ${FINAL}`, [key]);
    if (n >= 5) throw new HttpError(429, "too_many_jobs", "Wait until your other jobs are finished.");
    const [row] = await q(`insert into public.generation_jobs (${column}, kind, provider, input, timeout_sec, max_attempts) values ($1${cast}, $2, $3, $4::text::jsonb, $5, $6) returning ${FIELDS}`,
      [key, j.kind, j.provider, json(j.input), j.timeoutSec ?? 60, j.maxAttempts ?? 3]);
    return toJob(row);
  });
  runSoon(job.id);
  return job;
}
export async function getJob(owner: JobOwner, id: string): Promise<Job> {
  const [where, key] = owned(owner);
  const [row] = await systemTx((q) => q(`select ${FIELDS} from public.generation_jobs where ${where} and id = $2`, [key, id]));
  if (!row) throw notFound();
  return toJob(row);
}
export async function listJobs(owner: JobOwner, limit = 20): Promise<Job[]> {
  const [where, key] = owned(owner);
  return (await systemTx((q) => q(`select ${FIELDS} from public.generation_jobs where ${where} order by created_at desc limit $2`, [key, limit]))).map(toJob);
}
/** Takes effect at once. A running handler notices through its signal. */
export async function cancelJob(owner: JobOwner, id: string): Promise<Job> {
  const [where, key] = owned(owner);
  const hit = await systemTx((q) => q(`update public.generation_jobs set state = 'cancelled', progress = null, input = '{}', ${RELEASE} where ${where} and id = $2 and state not in ${FINAL} returning id`, [key, id]));
  if (hit.length) running.get(id)?.abort(new Error("cancelled"));
  return getJob(owner, id);
}
/** Starts a failed job again from the beginning. */
export async function retryJob(owner: JobOwner, id: string): Promise<Job> {
  const [where, key] = owned(owner);
  const [row] = await systemTx((q) => q(`update public.generation_jobs set state = 'queued', attempts = 0, error = null, progress = null, run_after = now() where ${where} and id = $2 and state = 'failed' and updated_at > now() - interval '24 hours' returning ${FIELDS}`, [key, id]));
  if (!row) { await getJob(owner, id); throw new HttpError(409, "not_failed", "Only a job that failed in the last day can be started again."); }
  runSoon(id);
  return toJob(row);
}

/** After the response where Next allows it, otherwise right away in this process. */
export function runSoon(id: string): void {
  const work = () => runJob(id).then(() => undefined, (e: unknown) => console.error(`Job ${id}: ${describe(e)}`));
  try { after(work); } catch { void work(); }
}

const running = new Map<string, AbortController>();
interface Claimed { id: string; kind: string; input: unknown; user_id: string | null; attempts: number; max_attempts: number; timeout_sec: number; lock_token: string }

/** Takes one due job, or the given one. Two workers can never hold the same job. */
async function claim(id?: string): Promise<Claimed | null> {
  const [job] = await systemTx((q) => q<Claimed>(
    `update public.generation_jobs set state = 'preparing', attempts = attempts + 1, progress = null, error = null, lock_token = $1, locked_until = now() + make_interval(secs => timeout_sec + 15)
     where id = (select j.id from public.generation_jobs j where j.state = 'queued' and j.run_after <= now() ${id ? "and j.id = $2" : ""} order by j.run_after limit 1 for update skip locked)
     returning id, kind, input, user_id, attempts::int, max_attempts::int, timeout_sec, lock_token`, id ? [randomUUID(), id] : [randomUUID()]));
  return job ?? null;
}

/** Runs one job if there is one to run. Returns its id. */
export async function runJob(id?: string): Promise<string | null> {
  const job = await claim(id);
  if (!job) return null;
  const abort = new AbortController(), timer = setTimeout(() => abort.abort(new Error("timeout")), job.timeout_sec * 1000);
  running.set(job.id, abort);
  /** Writes only while this worker still holds the job. */
  const write = async (sql: string, params: (string | number | null)[] = []): Promise<boolean> =>
    (await systemTx((q) => q(`update public.generation_jobs set ${sql} where id = $1 and lock_token = $2 returning id`, [job.id, job.lock_token, ...params]))).length > 0;
  try {
    const handler = Object.hasOwn(HANDLERS, job.kind) ? await HANDLERS[job.kind]() : null;
    if (!handler) throw new JobError("This server cannot run that kind of job.");
    const stopped = new Promise<never>((_, fail) => abort.signal.addEventListener("abort", () => fail(abort.signal.reason), { once: true }));
    const result = await Promise.race([stopped, handler.run({
      id: job.id, input: job.input, userId: job.user_id, attempt: job.attempts, signal: abort.signal,
      async setState(state, progress = null) {
        const p = progress === null ? null : Math.min(1, Math.max(0, progress));
        if (!(await write("state = $3, progress = $4", [state, p]))) { abort.abort(new Error("cancelled")); abort.signal.throwIfAborted(); }
      },
    })]);
    // The input may point at a private photo, so it goes as soon as it is not needed.
    await write(`state = 'completed', progress = null, result = $3::text::jsonb, input = '{}', ${RELEASE}`, [json(result ?? null)]);
  } catch (e) {
    const known = e instanceof JobError, late = !known && abort.signal.aborted;
    if (!known && !late) console.error(`Job ${job.id}: ${describe(e)}`);
    const message = (known ? e.message : late ? "This took too long." : "This did not work.").slice(0, 500);
    const again = (known ? e.retry : true) && job.attempts < job.max_attempts;
    // Waits 5 s, 20 s, 80 s and so on.
    const wait = 5 * 4 ** (job.attempts - 1);
    if (again) { if (await write(`state = 'queued', progress = null, error = $3, run_after = now() + make_interval(secs => $4), ${RELEASE}`, [message, wait])) laterHere(job.id, wait); }
    else await write(`state = 'failed', progress = null, error = $3, ${RELEASE}`, [message]);
  } finally { clearTimeout(timer); running.delete(job.id); }
  return job.id;
}
/** A server that stays up retries on time. On serverless a status request or the cron route does it. */
function laterHere(id: string, seconds: number): void {
  if (!process.env.VERCEL) setTimeout(() => void runJob(id).catch(() => {}), seconds * 1000 + 200).unref();
}

/** Puts jobs whose worker died back in the queue, or gives up on them. */
export async function recoverStale(): Promise<number> {
  return (await systemTx((q) => q(
    `update public.generation_jobs set state = case when attempts < max_attempts then 'queued' else 'failed' end, error = 'The server stopped while working on this.',
      progress = null, run_after = now(), ${RELEASE} where state <> 'queued' and state not in ${FINAL} and locked_until < now() returning id`))).length;
}
/** For status requests: starts this job when its time has come, so polling keeps it moving without a worker. */
export async function nudge(owner: JobOwner, id: string): Promise<Job> {
  let job = await getJob(owner, id);
  const stalled = !["queued", "completed", "failed", "cancelled"].includes(job.state) && Date.now() - Date.parse(job.updatedAt) > 30_000;
  if (stalled && (await recoverStale())) job = await getJob(owner, id);
  if (job.state === "queued") runSoon(id);
  return job;
}
export async function runDue(limit = 10): Promise<number> {
  await recoverStale();
  let n = 0;
  while (n < limit && (await runJob())) n++;
  return n;
}
