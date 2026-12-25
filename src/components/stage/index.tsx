"use client";
import dynamic from "next/dynamic";
import type { StageControls, StageOptions } from "@/three/types";

export interface StageProps {
  options: StageOptions;
  selected?: string | null;
  onSelect?: (garmentId: string | null, figureId: string) => void;
  onReady?: (controls: StageControls) => void;
  onError?: (message: string) => void;
  className?: string;
}

/** The fitting stage. Three.js is only downloaded when this mounts in a browser. */
export const Stage = dynamic<StageProps>(() => import("./stage-canvas"), { ssr: false });
