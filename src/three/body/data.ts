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
export type FineTapeId = "bust" | "underbust" | "upperChest" | "abdomen" | "highHip" | "upperArm" | "forearm" | "wrist" | "knee" | "ankle";
type Tape = [a: number, b: number, t: number][];
type V3 = [number, number, number];
/** public/assets/body/models: the female body and the finer measures, as more morphs on the same mesh. Written by pipeline/src/body_models.py. */
interface ModelsJson {
  version: number; vertexCount: number; morphNames: string[]; jointMorphs: number[][][]; tapes: Record<FineTapeId, Tape>;
  /** Two directions across a limb, in which its girth is laid flat. The others lie level. */ planes: Partial<Record<FineTapeId, [V3, V3]>>;
  volume: { g: number[]; h: number[][] };
}

export interface BodyData extends Omit<BodyJson, "blocks"> {
  /** Morphs of the body itself. Those after them belong to `fine`. */ own: number;
  fine: Pick<ModelsJson, "tapes" | "planes"> | null;
  position: Float32Array; index: Uint16Array; skinIndex: Uint8Array; skinWeight: Uint8Array;
  /** Sixteen-bit steps, one block per morph: all x, then all y, then all z. */
  morphs: Int16Array;
}

const unpack = (packed: Uint8Array): Int16Array => {
  const n = packed.length / 2, out = new Int16Array(n);
  for (let i = 0; i < n; i++) out[i] = packed[i] | (packed[n + i] << 8);
  return out;
};
/** Puts the models behind the body's own morphs, whose numbers stay as they are. */
export function withModels(d: BodyData, json: ModelsJson, raw: Uint8Array): BodyData {
  if (json.vertexCount !== d.vertexCount) throw new Error("The mannequin files do not belong together.");
  const more = unpack(raw), morphs = new Int16Array(d.morphs.length + more.length), { g, h } = d.volume;
  morphs.set(d.morphs); morphs.set(more, d.morphs.length);
  return {
    ...d, morphs, morphNames: [...d.morphNames, ...json.morphNames], jointMorphs: [...d.jointMorphs, ...json.jointMorphs], fine: { tapes: json.tapes, planes: json.planes },
    volume: { ...d.volume, g: [...g, ...json.volume.g], h: [...h.map((row, i) => [...row, ...json.volume.h.map((r) => r[i])]), ...json.volume.h] },
  };
}

export function parseBody(json: BodyJson, raw: ArrayBuffer): BodyData {
  const at = (k: keyof BodyJson["blocks"]) => json.blocks[k];
  const morphs = unpack(new Uint8Array(raw, ...at("morphs")));
  const { blocks: _, ...rest } = json;
  void _;
  return {
    ...rest, morphs, own: json.morphNames.length, fine: null,
    position: new Float32Array(raw, at("position")[0], json.vertexCount * 3),
    index: new Uint16Array(raw, at("index")[0], json.triangleCount * 3),
    skinIndex: new Uint8Array(raw, ...at("skinIndex")),
    skinWeight: new Uint8Array(raw, ...at("skinWeight")),
  };
}

let pending: Promise<BodyData> | null = null;
export function loadBody(base = "/assets/body"): Promise<BodyData> {
  pending ??= (async () => {
    const get = async (name: string) => { const r = await fetch(`${base}/${name}`); if (!r.ok) throw new Error("The mannequin files could not be loaded."); return r; };
    const file = async (name: string): Promise<ArrayBuffer> => {
      const bytes = new Uint8Array(await (await get(name)).arrayBuffer());
      // Some servers unpack .gz on the way. Only unpack what still carries the gzip signature.
      return bytes[0] === 0x1f && bytes[1] === 0x8b ? new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer() : bytes.buffer;
    };
    const [json, raw, models, more] = await Promise.all([get("body.json").then((r) => r.json() as Promise<BodyJson>), file("body.bin.gz"), get("models.json").then((r) => r.json() as Promise<ModelsJson>), file("models.bin.gz")]);
    return withModels(parseBody(json, raw), models, new Uint8Array(more));
  })();
  pending.catch(() => { pending = null; });
  return pending;
}
