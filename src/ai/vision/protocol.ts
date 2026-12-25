/** Messages between the page and the vision worker. Each task has its own model, loaded on first use. */
export type VisionTask = "detect" | "mask" | "tag";
export type VisionRequest = { id: number } & (
  | { kind: "run"; task: VisionTask; input: Float32Array<ArrayBuffer>; width: number; height: number }
  | { kind: "call"; name: string; args: unknown[] } | { kind: "cancel" });
export type VisionReply = { id: number } & (
  | { kind: "download"; loaded: number; total: number | null } | { kind: "stage"; stage: "loading" | "analyzing" }
  | { kind: "done"; data: Float32Array; second?: Float32Array; dims: number[] } | { kind: "result"; value: unknown }
  | { kind: "error"; /** model: did not run. load: did not arrive. picture: the file could not be opened. work: anything else */ why: "model" | "load" | "picture" | "work" });
