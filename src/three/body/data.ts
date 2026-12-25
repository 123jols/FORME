/** Reads public/assets/body: base mesh, skin, morph deltas and measuring tapes. Written by pipeline/src/body.py. */
interface BodyJson {
  version: number; vertexCount: number; triangleCount: number;
  blocks: Record<"position" | "index" | "skinIndex" | "skinWeight" | "morphs", [offset: number, length: number]>;
  morphStep: number; morphNames: string[]; jointNames: string[]; parents: number[];
  joints: number[][]; jointMorphs: number[][][];
  tapes: Record<TapeId, [a: number, b: number, t: number][]>;
  points: { shoulder: [number, number]; acromion: number; crotch: number; crown: number[]; sole: number[] };
  volume: { v0: number; g: number[]; h: number[][] };
}
export type TapeId = "chest" | "waist" | "hip" | "thigh" | "calf" | "neck";

export interface BodyData extends Omit<BodyJson, "blocks"> {
  position: Float32Array; index: Uint16Array; skinIndex: Uint8Array; skinWeight: Uint8Array;
  /** Sixteen-bit steps, one block per morph: all x, then all y, then all z. */
  morphs: Int16Array;
}

export function parseBody(json: BodyJson, raw: ArrayBuffer): BodyData {
  const at = (k: keyof BodyJson["blocks"]) => json.blocks[k];
  const packed = new Uint8Array(raw, ...at("morphs"));
  const n = packed.length / 2;
  const morphs = new Int16Array(n);
  for (let i = 0; i < n; i++) morphs[i] = packed[i] | (packed[n + i] << 8);
  const { blocks: _, ...rest } = json;
  void _;
  return {
    ...rest, morphs,
    position: new Float32Array(raw, at("position")[0], json.vertexCount * 3),
    index: new Uint16Array(raw, at("index")[0], json.triangleCount * 3),
    skinIndex: new Uint8Array(raw, ...at("skinIndex")),
    skinWeight: new Uint8Array(raw, ...at("skinWeight")),
  };
}

let pending: Promise<BodyData> | null = null;
export function loadBody(base = "/assets/body"): Promise<BodyData> {
  pending ??= (async () => {
    const [j, b] = await Promise.all([fetch(`${base}/body.json`), fetch(`${base}/body.bin.gz`)]);
    if (!j.ok || !b.ok) throw new Error("The mannequin files could not be loaded.");
    const bytes = new Uint8Array(await b.arrayBuffer());
    // Some servers unpack .gz on the way. Only unpack what still carries the gzip signature.
    const raw = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
      : bytes.buffer;
    return parseBody((await j.json()) as BodyJson, raw);
  })();
  pending.catch(() => { pending = null; });
  return pending;
}
