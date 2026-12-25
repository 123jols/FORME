"use client";
import { useEffect } from "react";
import { create } from "zustand";
import type { StageControls, StageInsets, StageMeasure, StageOptions, StageRect } from "@/three/types";

/** What a page changes about the shared stage. Everything left out comes from the studio store. */
export type StageOverrides = Partial<Omit<StageOptions, "reducedMotion">>;
declare global { interface Window { __forme?: { stage: StageControls; measure(): StageMeasure } } }
interface StageView {
  controls: StageControls | null; error: string | null; /** No WebGL: a still picture stands in, and nothing more will load. */ still: boolean; overrides: StageOverrides | null;
  /** Viewport CSS px that belong to the 3D clothes of the wardrobe. null when closed or shown as DOM. */ clothes: StageRect | null;
  setControls(c: StageControls | null): void; setError(e: string | null): void;
}
export const useStageView = create<StageView>((set) => ({
  controls: null, error: null, still: false, overrides: null, clothes: null,
  setControls(controls) {
    // The e2e suite reads real mesh sizes through this. It is not in the production bundle.
    if (process.env.NODE_ENV !== "production" && controls) window.__forme = { stage: controls, measure: () => controls.measure() };
    set({ controls, error: null });
  },
  setError: (error) => set({ error }),
}));
export const stageControls = () => useStageView.getState().controls;

/** Hold overrides while the page is on screen. Pass a memoised object. Effects also clean up when Next hides the page. */
export function useStageOverrides(o: StageOverrides) {
  useEffect(() => {
    useStageView.setState({ overrides: o });
    return () => useStageView.setState((s) => (s.overrides === o ? { overrides: null } : s));
  }, [o]);
}
export const NO_INSETS: StageInsets = { top: 0, right: 0, bottom: 0, left: 0 };
