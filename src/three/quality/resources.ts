/**
 * Loads things for the graphics card, shares them, and lets them go again. One budget in bytes for all kinds together, because a phone has
 * one memory. What is in use is never thrown away; what nobody uses goes oldest first.
 */
/** Smaller is sooner. */
export const PRIORITY = { worn: 0, inspected: 1, near: 2, likely: 3 } as const;
export type Priority = (typeof PRIORITY)[keyof typeof PRIORITY];

interface Held { bytes: number; users: number; used: number; drop(): void }
export interface Budget {
  readonly limit: number; readonly bytes: number; readonly count: number;
  /** Changing the level may shrink it; what is idle and too much goes at once. */ setLimit(bytes: number): void;
  /** Lets go of everything idle, for example when the app goes to the background. */ clearIdle(): void;
}
class SharedBudget implements Budget {
  readonly held = new Set<Held>();
  clock = 0;
  constructor(public limit: number) {}
  get bytes(): number { let n = 0; for (const h of this.held) n += h.bytes; return n; }
  get count(): number { return this.held.size; }
  setLimit(bytes: number): void { this.limit = bytes; this.trim(); }
  clearIdle(): void { this.trim(0); }
  trim(limit = this.limit): void {
    let over = this.bytes - limit;
    if (over <= 0) return;
    for (const h of [...this.held].filter((x) => x.users === 0).sort((a, b) => a.used - b.used)) {
      if (over <= 0) return;
      this.held.delete(h); over -= h.bytes; h.drop();
    }
  }
}
export const createBudget = (bytes: number): Budget => new SharedBudget(bytes);

export interface PoolOptions<T> {
  /** Must stop when the signal says so, if it can. */ load(key: string, signal: AbortSignal): Promise<T>;
  bytes(value: T): number; dispose(value: T): void;
  budget: Budget; /** Loads at the same time. */ parallel?: number;
}
export interface Lease<T> { /** Rejects with an AbortError when released before it arrived. */ readonly value: Promise<T>; /** More than once does no harm. */ release(): void }
export interface Pool<T> { acquire(key: string, priority?: Priority): Lease<T>; /** Ready now, without a lease. */ peek(key: string): T | undefined; readonly waiting: number }

interface Item<T> { key: string; priority: Priority; order: number; users: number; stop: AbortController; started: boolean; promise: Promise<T>; ok(v: T): void; no(e: unknown): void; value?: T; held?: Held }
const aborted = () => new DOMException("No longer needed", "AbortError");

export function createPool<T>({ load, bytes, dispose, budget, parallel = 3 }: PoolOptions<T>): Pool<T> {
  const shared = budget as SharedBudget, items = new Map<string, Item<T>>();
  let running = 0, order = 0;
  const forget = (i: Item<T>) => { if (items.get(i.key) === i) items.delete(i.key); };
  const next = () => {
    while (running < parallel) {
      const i = [...items.values()].filter((x) => !x.started).sort((a, b) => a.priority - b.priority || a.order - b.order)[0];
      if (!i) return;
      i.started = true; running++;
      void load(i.key, i.stop.signal).then((value) => {
        // It was given up while the last bytes came in, and nothing else will free it.
        if (i.stop.signal.aborted) { dispose(value); return; }
        i.value = value;
        i.held = { bytes: bytes(value), users: i.users, used: ++shared.clock, drop: () => { forget(i); dispose(value); } };
        shared.held.add(i.held); i.ok(value); shared.trim();
      }, (e: unknown) => { forget(i); i.no(e); }).finally(() => { running--; next(); });
    }
  };
  return {
    acquire(key, priority = PRIORITY.worn) {
      let i = items.get(key);
      if (!i) {
        let resolve!: (v: T) => void, reject!: (e: unknown) => void;
        // Promise.withResolvers is missing on iPhones before iOS 17.4.
        const promise = new Promise<T>((ok, no) => { resolve = ok; reject = no; });
        promise.catch(() => undefined);
        i = { key, priority, order: ++order, users: 0, stop: new AbortController(), started: false, promise, ok: resolve, no: reject };
        items.set(key, i);
      }
      const item = i; let mine = true;
      item.priority = Math.min(item.priority, priority) as Priority; item.users++;
      if (item.held) { item.held.users = item.users; item.held.used = ++shared.clock; }
      next();
      return {
        value: item.promise,
        release() {
          if (!mine) return;
          mine = false; item.users--;
          if (item.held) { item.held.users = item.users; item.held.used = ++shared.clock; shared.trim(); return; }
          if (item.users > 0) return;
          forget(item); item.stop.abort(); item.no(aborted());
        },
      };
    },
    peek: (key) => items.get(key)?.value,
    get waiting() { let n = 0; for (const i of items.values()) if (!i.held) n++; return n; },
  };
}
