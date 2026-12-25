"use client";
import { usePathname } from "next/navigation";
import { useMemo, useState } from "react";
import { Stage } from "@/components/stage";
import { playOpening } from "@/motion/use-opening";
import { useHydrated, useReducedMotionPref, useLens, useRackStore, useStageItems, useStageLight, useStudio } from "@/state";
import { useStageMode } from "@/three/stage/use-mode";
import type { StageOptions } from "@/three/types";
import { usesStage } from "./routes";
import { useAppearance } from "./use-appearance";
import { NO_INSETS, useStageView } from "./stage-view";

/** The one WebGL canvas. It mounts on the first page that needs it, then stays and is only hidden elsewhere. */
export function StageHost() {
  const path = usePathname();
  const shown = usesStage(path);
  const [used, setUsed] = useState(shown);
  if (shown && !used) setUsed(true);

  const ready = useHydrated();
  const reducedMotion = useReducedMotionPref();
  const { outfit, body, scene, camera } = useStudio();
  const { lighting, day } = useStageLight(), silhouette = useLens((s) => s.silhouette);
  const items = useStageItems();
  const appearance = useAppearance();
  const { overrides, error, setControls, setError } = useStageView();
  const options = useMemo<StageOptions>(() => ({
    figures: [{ id: "main", items, measurements: body.measurements, finish: body.finish, pose: outfit.pose }],
    appearance, scene, lighting, day, silhouette, camera, insets: NO_INSETS, layout: "single", split: 0.5, ...overrides, reducedMotion,
  }), [items, outfit.pose, appearance, body, scene, lighting, day, silhouette, camera, overrides, reducedMotion]);

  return (
    <div className="fixed inset-0 z-stage" style={{ visibility: shown ? "visible" : "hidden" }} aria-hidden={!shown}>
      {used && ready && (
        <Stage options={options} onReady={(c) => { setControls(c); if (path === "/") playOpening((p) => c.setOpening(p)); }} onError={setError}
          onSelect={(id) => { if (id && useStageMode.getState().mode === "rack") useRackStore.getState().showWorn(id); }} />
      )}
      {error && <p role="alert" className="absolute inset-0 grid place-content-center px-gutter text-center text-ink-soft">{error}</p>}
    </div>
  );
}
