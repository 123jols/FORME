"use client";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Stage } from "@/components/stage";
import { playOpening } from "@/motion/use-opening";
import { useHydrated, useReducedMotionPref, useLens, useRackStore, useShownBody, useStageItems, useStageLight, useStudio } from "@/state";
import type { StageOptions } from "@/three/types";
import { usePhone } from "@/components/ui/use-phone";
import { isMannequinPage, usesStage } from "./routes";
import { useAppearance } from "./use-appearance";
import { NO_INSETS, useStageView } from "./stage-view";

/** Where the mannequin will stand in the wardrobe before its rooms are measured: above the clothes on a phone, right of them on a desk. */
const STUDIO_PHONE = { top: 64, right: 0, bottom: "50%", left: 0 }, STUDIO = { top: 72, right: 0, bottom: 72, left: "57%" };

/** The one WebGL canvas. It mounts on the first page that needs it, then stays and is only hidden elsewhere. On Home it scrolls away with the page. */
export function StageHost() {
  const path = usePathname();
  const router = useRouter();
  const shown = usesStage(path);
  const [used, setUsed] = useState(shown);
  if (shown && !used) setUsed(true);

  const ready = useHydrated(), phone = usePhone();
  const reducedMotion = useReducedMotionPref();
  const { outfit, scene, camera } = useStudio(), body = useShownBody();
  const { lighting, day } = useStageLight(), silhouette = useLens((s) => s.silhouette);
  const items = useStageItems();
  const appearance = useAppearance();
  const { overrides, controls, still, error, setControls, setError } = useStageView();
  const options = useMemo<StageOptions>(() => ({
    figures: [{ id: "main", items, measurements: body.measurements, model: body.model, finish: body.finish, pose: outfit.pose }],
    appearance, scene, lighting, day, silhouette, camera, insets: NO_INSETS, layout: "single", split: 0.5, ...overrides, reducedMotion,
  }), [items, outfit.pose, appearance, body, scene, lighting, day, silhouette, camera, overrides, reducedMotion]);

  /** The breakdown says itself how far it is. */
  const loading = shown && ready && !controls && !still && !error && path !== "/breakdown", { top, right, bottom, left } = options.insets ?? (phone ? STUDIO_PHONE : STUDIO);

  return (
    <div className={`${path === "/" ? "absolute" : "fixed"} inset-0 z-stage`} style={{ visibility: shown ? "visible" : "hidden" }} aria-hidden={!shown}>
      {used && ready && (
        <Stage options={options} onReady={(c) => { setControls(c); if (isMannequinPage(path)) playOpening((p) => c.setOpening(p)); }} onError={setError}
          onSelect={(id) => { if (!id || !isMannequinPage(path)) return; useRackStore.getState().showWorn(id); if (path !== "/wardrobe") router.push("/wardrobe"); }} />
      )}
      {loading && (
        <div className="pointer-events-none absolute grid place-items-center" style={{ top, right, bottom, left }}>
          <p role="status" data-testid="stage-loading" className="text-center text-ink-soft motion-safe:animate-pulse">Getting the mannequin ready</p>
        </div>
      )}
      {error && <p role="alert" className="absolute inset-0 grid place-content-center px-gutter text-center text-ink-soft">{error}</p>}
    </div>
  );
}
