import { create } from "zustand";
import type { StageModeId } from "./mode";

/** Which mode fills the room that `useStageView().clothes` marks. The page that owns the room sets it, and sets "rail" back when it closes. */
export const useStageMode = create<{ mode: StageModeId }>(() => ({ mode: "rail" }));
