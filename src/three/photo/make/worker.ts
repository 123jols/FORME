import type { BodyShape } from "./body";
import { makeGarment, type MadeGarment, type MakeInput } from ".";

export interface MakeRequest { input: MakeInput; body: BodyShape }
export type MakeReply = { made: MadeGarment } | { error: string };
// A page's `self` is typed as a window here; only these two members are used.
const here = self as unknown as { onmessage: ((e: MessageEvent<MakeRequest>) => void) | null; postMessage(m: MakeReply, transfer?: Transferable[]): void };
here.onmessage = ({ data }) => {
  try {
    const made = makeGarment(data.input, data.body);
    here.postMessage({ made }, [...new Set(Object.values(made).map((a: MadeGarment[keyof MadeGarment]) => a.buffer))] as Transferable[]);
  } catch (e) { here.postMessage({ error: e instanceof Error ? e.message : "The shape could not be made." }); }
};
