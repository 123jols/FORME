import { describe, expect, it } from "vitest";
import { createBudget, createPool, PRIORITY } from "./resources";

function world(limit = 100, parallel = 2) {
  const started: string[] = [], gone: string[] = [], open = new Map<string, { ok(): void; no(e: Error): void; signal: AbortSignal }>(), budget = createBudget(limit);
  const pool = createPool<string>({
    budget, parallel, bytes: () => 40, dispose: (v) => gone.push(v),
    load: (key, signal) => { started.push(key); return new Promise((ok, no) => open.set(key, { ok: () => ok(key), no, signal })); },
  });
  const arrive = async (key: string) => { open.get(key)!.ok(); await new Promise((r) => setTimeout(r)); };
  return { pool, budget, started, gone, open, arrive };
}

describe("resources", () => {
  it("loads a thing once for everyone who wears it", async () => {
    const w = world(), a = w.pool.acquire("tee"), b = w.pool.acquire("tee");
    await w.arrive("tee");
    expect(await a.value).toBe(await b.value);
    expect(w.started).toEqual(["tee"]);
    a.release(); a.release();
    w.budget.clearIdle(); expect(w.gone).toEqual([]);
    b.release(); w.budget.clearIdle(); expect(w.gone).toEqual(["tee"]);
  });
  it("takes what is worn before what is only near", async () => {
    const w = world(100, 1);
    w.pool.acquire("first", PRIORITY.near); w.pool.acquire("likely", PRIORITY.likely); w.pool.acquire("near", PRIORITY.near); w.pool.acquire("worn", PRIORITY.worn);
    w.pool.acquire("likely", PRIORITY.inspected);
    for (const k of ["first", "worn", "likely", "near"]) await w.arrive(k);
    expect(w.started).toEqual(["first", "worn", "likely", "near"]);
  });
  it("cancels what nobody wants any more, before and while it loads", async () => {
    const w = world(100, 1), a = w.pool.acquire("a"), b = w.pool.acquire("b");
    b.release(); a.release();
    await expect(a.value).rejects.toMatchObject({ name: "AbortError" });
    expect(w.open.get("a")!.signal.aborted).toBe(true);
    const again = w.pool.acquire("a");
    await w.arrive("a"); // the old one arrives after all
    expect(w.gone).toEqual(["a"]);
    await w.arrive("a");
    expect(await again.value).toBe("a");
    expect(w.started).toEqual(["a", "a"]);
  });
  it("lets the oldest idle thing go when the budget is full, never one in use", async () => {
    const w = world(100), [a, b, c] = ["a", "b", "c"].map((k) => w.pool.acquire(k));
    for (const k of ["a", "b", "c"]) await w.arrive(k);
    expect([w.budget.bytes, w.gone]).toEqual([120, []]);
    b.release(); expect(w.gone).toEqual(["b"]);
    a.release(); c.release(); w.budget.setLimit(50);
    expect(w.gone).toEqual(["b", "a"]);
    expect([w.pool.peek("a"), w.pool.peek("c")]).toEqual([undefined, "c"]);
  });
  it("shares one budget between kinds", async () => {
    const w = world(50), other = createPool<number>({ budget: w.budget, load: async () => 1, bytes: () => 30, dispose: () => w.gone.push("map") });
    const m = other.acquire("map"); await m.value; m.release();
    w.pool.acquire("tee"); await w.arrive("tee");
    expect(w.gone).toEqual(["map"]);
  });
  it("tries again after a failure", async () => {
    const w = world(), a = w.pool.acquire("a");
    w.open.get("a")!.no(new Error("offline"));
    await expect(a.value).rejects.toThrow("offline");
    a.release();
    const b = w.pool.acquire("a"); await w.arrive("a");
    expect(await b.value).toBe("a");
  });
});
