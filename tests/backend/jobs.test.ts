import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { systemTx } from "@/server/db";
import { cancelJob, enqueue, getJob, JobError, recoverStale, retryJob, runDue, runJob, type JobContext, type JobOwner } from "@/server/jobs";
import { HANDLERS } from "@/server/jobs/handlers";
import { freshBackend, START_MS } from "./harness";

let stop: () => Promise<void>, run: (c: JobContext) => Promise<unknown>;
const guest: JobOwner = { guestKey: "a".repeat(64) };
beforeAll(async () => {
  stop = await freshBackend();
  HANDLERS.test = async () => ({ run: (c) => run(c) });
}, START_MS);
afterAll(async () => { delete HANDLERS.test; await stop(); });
beforeEach(async () => { await systemTx((q) => q("delete from generation_jobs")); });

/** Inserts without starting it, unlike enqueue. */
const queued = async (o: { attempts?: number; max?: number; timeout?: number } = {}) => (await systemTx((q) => q<{ id: string }>(
  "insert into generation_jobs (guest_key, kind, provider, input, attempts, max_attempts, timeout_sec) values ($1, 'test', 'local', '{\"photo\":\"p\"}', $2, $3, $4) returning id",
  [guest.guestKey as string, o.attempts ?? 0, o.max ?? 3, o.timeout ?? 30])))[0].id;
const due = (id: string) => systemTx((q) => q("update generation_jobs set run_after = now() where id = $1", [id]));
const raw = async (id: string) => (await systemTx((q) => q<{ input: object; wait: number; lock_token: string | null }>("select input, lock_token, extract(epoch from run_after - now())::float8 as wait from generation_jobs where id = $1", [id])))[0];

describe("job queue", () => {
  it("runs after enqueue, reports real states, and forgets its input", async () => {
    const seen: unknown[] = [];
    run = async (c) => { await c.setState("analyzing"); seen.push((await getJob(guest, c.id)).state); await c.setState("matching", 0.5); seen.push((await getJob(guest, c.id)).progress); return { found: 2 }; };
    const job = await enqueue({ owner: guest, kind: "test", provider: "local", input: { photo: "x" } });
    expect(job).toMatchObject({ state: "queued", progress: null });
    await vi.waitFor(async () => expect((await getJob(guest, job.id)).state).toBe("completed"), 12_000);
    expect(seen).toEqual(["analyzing", 0.5]);
    expect(await getJob(guest, job.id)).toMatchObject({ result: { found: 2 }, progress: null });
    expect((await raw(job.id)).input).toEqual({});
  });
  it("gives a job to one worker only", async () => {
    let runs = 0;
    run = async () => { runs++; };
    const id = await queued();
    expect((await Promise.all([runJob(id), runJob(id), runJob()])).filter(Boolean)).toEqual([id]);
    expect(runs).toBe(1);
  });
  it("tries again with growing pauses, then fails with an honest message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    run = async () => { throw new Error("secret detail"); };
    const id = await queued({ max: 2 });
    await runJob(id);
    expect(await getJob(guest, id)).toMatchObject({ state: "queued", error: "This did not work." });
    expect((await raw(id)).wait).toBeGreaterThan(3);
    expect(await runJob(id)).toBeNull();
    await due(id);
    await runJob(id);
    expect((await getJob(guest, id)).state).toBe("failed");
    run = async () => "ok";
    await retryJob(guest, id);
    await vi.waitFor(async () => expect((await getJob(guest, id)).state).toBe("completed"), 12_000);
  });
  it("does not repeat what cannot succeed", async () => {
    run = async () => { throw new JobError("There is no person in this picture."); };
    const id = await queued();
    await runJob(id);
    expect(await getJob(guest, id)).toMatchObject({ state: "failed", error: "There is no person in this picture." });
  });
  it("stops a running job on cancel, and its late result changes nothing", async () => {
    let aborted = false, begin = () => {};
    const started = new Promise<void>((r) => { begin = r; });
    run = (c) => new Promise((r) => { c.signal.addEventListener("abort", () => { aborted = true; r("late"); }); begin(); });
    const id = await queued(), work = runJob(id);
    await started;
    expect((await cancelJob(guest, id)).state).toBe("cancelled");
    await work;
    expect(aborted).toBe(true);
    expect(await getJob(guest, id)).toMatchObject({ state: "cancelled" });
    expect((await raw(id)).input).toEqual({});
  });
  it("ends a job that takes too long", async () => {
    run = (c) => new Promise((_, no) => c.signal.addEventListener("abort", () => no(c.signal.reason)));
    const id = await queued({ timeout: 1, max: 1 });
    await runJob(id);
    expect(await getJob(guest, id)).toMatchObject({ state: "failed", error: "This took too long." });
  });
  it("recovers jobs whose server died", async () => {
    run = async () => "done";
    const [a, b] = [await queued(), await queued({ attempts: 2 })];
    await systemTx((q) => q("update generation_jobs set state = 'rendering', attempts = attempts + 1, lock_token = gen_random_uuid(), locked_until = now() - interval '1 minute'"));
    expect(await recoverStale()).toBe(2);
    expect((await getJob(guest, b)).state).toBe("failed");
    expect(await runDue()).toBe(1);
    expect((await getJob(guest, a)).state).toBe("completed");
  });
  it("belongs to one owner", async () => {
    const id = await queued(), stranger = { guestKey: "b".repeat(64) };
    await expect(getJob(stranger, id)).rejects.toThrow("Not found");
    await expect(cancelJob(stranger, id)).rejects.toThrow("Not found");
    expect((await getJob(guest, id)).state).toBe("queued");
  });
});
