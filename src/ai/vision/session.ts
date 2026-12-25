"use client";
/** One worker that holds the vision models and the photo on the desk while a scan runs. close() gives all of their memory back; downloads stay in the browser's cache. */
import { ProviderError, type RunOptions } from "../providers/types";
import type { CallArgs, CallName, CallResult } from "./calls";
import type { VisionReply, VisionRequest, VisionTask } from "./protocol";

const TIMEOUT_MS = 5 * 60_000;
export interface VisionAnswer { data: Float32Array; second?: Float32Array; dims: number[] }
export interface VisionSession {
  run(task: VisionTask, input: Float32Array<ArrayBuffer>, width: number, height: number, o?: RunOptions): Promise<VisionAnswer>;
  /** Work on a photo. Requests run one after another; a cancelled one is skipped, and its answer never arrives. */
  call<K extends CallName>(name: K, args: CallArgs<K>, o?: RunOptions): Promise<CallResult<K>>;
  close(): void;
}
const FAILED = {
  model: "This device could not finish reading the photo. Fill in the details by hand instead.",
  load: "What reads the photo could not be loaded. Check the connection, or fill in the details by hand.",
  picture: "This browser cannot open that picture.",
  work: "The picture could not be worked on. Fill in the details by hand.",
};
const aborted = () => new DOMException("Cancelled", "AbortError");
type Ask = { kind: "run"; task: VisionTask; input: Float32Array<ArrayBuffer>; width: number; height: number } | { kind: "call"; name: string; args: unknown[] };

export function openVision(): VisionSession {
  let worker: Worker | null = null, next = 0;
  const waiting = new Map<number, { reply(m: VisionReply): void; fail(e: Error): void; loading: boolean }>();
  const drop = (e: Error) => { worker?.terminate(); worker = null; const all = [...waiting.values()]; waiting.clear(); all.forEach((w) => w.fail(e)); };
  const start = () => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    w.onmessage = ({ data }: MessageEvent<VisionReply>) => waiting.get(data.id)?.reply(data);
    w.onerror = (e) => { console.warn("Vision worker", e.message); drop(new ProviderError("Photo reading could not start in this browser. Fill in the details by hand instead.")); };
    return w;
  };
  const ask = <T>(m: Ask, transfer: Transferable[], o: RunOptions) => new Promise<T>((resolve, reject) => {
    if (o.signal?.aborted) return reject(aborted());
    const id = ++next, w = (worker ??= start());
    const end = (f: () => void) => { clearTimeout(timer); o.signal?.removeEventListener("abort", abort); waiting.delete(id); f(); };
    const abort = () => {
      const loading = waiting.get(id)?.loading;
      end(() => reject(aborted()));
      // A download goes on until the worker ends. Anything else is short: its answer is just not wanted any more.
      if (loading && !waiting.size) drop(aborted()); else w.postMessage({ id, kind: "cancel" } satisfies VisionRequest);
    };
    const timer = setTimeout(() => { end(() => reject(new ProviderError("Reading the photo took too long on this device. Fill in the details by hand instead.", true))); drop(new ProviderError("Stopped.", true)); }, TIMEOUT_MS);
    o.signal?.addEventListener("abort", abort);
    waiting.set(id, {
      loading: false,
      fail: (e) => end(() => reject(e)),
      reply(r) {
        const me = waiting.get(id);
        if (r.kind === "download") o.onDownload?.(r.loaded, r.total);
        else if (r.kind === "stage") { if (me) me.loading = r.stage === "loading"; o.onStage?.(r.stage); }
        else if (r.kind === "done") end(() => resolve(r as T));
        else if (r.kind === "result") end(() => resolve(r.value as T));
        else end(() => reject(new ProviderError(FAILED[r.why], r.why !== "picture")));
      },
    });
    w.postMessage({ ...m, id } satisfies VisionRequest, transfer);
  });
  return {
    run: (task, input, width, height, o = {}) => ask<VisionAnswer>({ kind: "run", task, input, width, height }, [input.buffer], o),
    call: <K extends CallName>(name: K, args: CallArgs<K>, o: RunOptions = {}) => ask<CallResult<K>>({ kind: "call", name, args }, [], o),
    close: () => { if (worker) drop(new DOMException("Closed", "AbortError")); },
  };
}
