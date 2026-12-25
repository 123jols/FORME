import { AutoModel, AutoModelForObjectDetection, env, SiglipVisionModel, Tensor, type PreTrainedModel, type ProgressInfo } from "@huggingface/transformers";
import { createDesk, type Desk } from "./desk";
import { DETECTOR, MASKER, RUNTIME_PATH, TAGGER } from "./model";
import { NotAPicture } from "./pixels";
import type { VisionReply, VisionRequest, VisionTask } from "./protocol";

const post = (m: VisionReply, transfer: Transferable[] = []) => self.postMessage(m, { transfer });
env.allowLocalModels = true;
env.localModelPath = `${self.location.origin}/FORME/assets/models/`;
env.useWasmCache = false;
const wasm = env.backends.onnx.wasm;
if (wasm) {
  // Our own copy of the runtime. The library's default is a public CDN.
  wasm.wasmPaths = { mjs: `${self.location.origin}${RUNTIME_PATH}ort-wasm-simd-threaded.mjs`, wasm: `${self.location.origin}${RUNTIME_PATH}ort-wasm-simd-threaded.wasm` };
  wasm.numThreads = 1;
}

const models = new Map<VisionTask, Promise<PreTrainedModel>>();
function load(task: VisionTask, id: number): Promise<PreTrainedModel> {
  const progress_callback = (p: ProgressInfo) => { if (p.status === "progress" && p.file.endsWith(".onnx")) post({ id, kind: "download", loaded: p.loaded, total: p.total || null }); };
  const o = { device: "wasm" as const, progress_callback };
  if (task === "mask") return AutoModel.from_pretrained(MASKER.id, { ...o, dtype: "fp32", local_files_only: true });
  if (task === "tag") return SiglipVisionModel.from_pretrained(TAGGER.id, { ...o, dtype: TAGGER.dtype, local_files_only: true });
  return AutoModelForObjectDetection.from_pretrained(DETECTOR.id, { ...o, revision: DETECTOR.revision, dtype: DETECTOR.dtype });
}

/** The model could not be fetched or started, as opposed to failing on this picture. */
class LoadError extends Error {}
let now = 0;
async function run(task: VisionTask, input: Float32Array<ArrayBuffer>, width: number, height: number) {
  const id = now;
  if (!models.has(task)) { post({ id, kind: "stage", stage: "loading" }); models.set(task, load(task, id)); }
  let model: PreTrainedModel;
  try { model = await (models.get(task) as Promise<PreTrainedModel>); } catch (e) { models.delete(task); throw new LoadError(String(e)); }
  post({ id, kind: "stage", stage: "analyzing" });
  const tensor = new Tensor("float32", input, [1, 3, height, width]);
  const out = (await model(task === "mask" ? { [MASKER.input]: tensor } : { pixel_values: tensor })) as Record<string, Tensor>;
  const main = task === "detect" ? out.logits : task === "mask" ? out[MASKER.output] : (out.image_embeds ?? out.pooler_output);
  // Copies, because the runtime reuses its memory.
  const answer = { data: Float32Array.from(main.data as Float32Array), dims: main.dims, ...(task === "detect" ? { second: Float32Array.from(out.pred_boxes.data as Float32Array) } : {}) };
  for (const t of Object.values(out)) t.dispose?.();
  return answer;
}
const desk: Desk = createDesk(run), cancelled = new Set<number>();
const calls = desk as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>;

async function handle(m: Exclude<VisionRequest, { kind: "cancel" }>) {
  if (cancelled.delete(m.id)) return;
  now = m.id;
  try {
    if (m.kind === "call") {
      if (!Object.hasOwn(desk, m.name)) throw new Error(`Unknown call ${m.name}`);
      post({ id: m.id, kind: "result", value: await calls[m.name](...m.args) });
    } else {
      const a = await run(m.task, m.input, m.width, m.height);
      post({ id: m.id, kind: "done", ...a }, a.second ? [a.data.buffer, a.second.buffer] : [a.data.buffer]);
    }
  } catch (e) {
    console.warn("Vision", e);
    post({ id: m.id, kind: "error", why: e instanceof LoadError ? "load" : e instanceof NotAPicture ? "picture" : m.kind === "run" ? "model" : "work" });
  } finally { cancelled.delete(m.id); }
}
// One thing after another: two photos never lie open at the same time.
let queue: Promise<void> = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<VisionRequest>) => { if (data.kind === "cancel") cancelled.add(data.id); else queue = queue.then(() => handle(data)); };
