"use client";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useLayoutEffect, useState, type ReactNode } from "react";
import type { AppearanceId, LightingSettings, PoseId, SceneId, StudioId } from "@/contracts";
import { stageControls } from "@/components/shell/stage-view";
import { LensMenu } from "./LensMenu";
import { POSES, STUDIOS, studioOf, VIEWS } from "@/data/studio";

interface Props {
  pose: PoseId; onPose(p: PoseId): void;
  appearance: AppearanceId; scene: SceneId | null; onStudio(s: StudioId): void;
  lighting: LightingSettings; onLighting(l: Partial<LightingSettings>): void;
  onDragStart(): void; onDragEnd(): void;
}

export function Menu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Next keeps hidden pages mounted, so a menu must close itself when its page goes away.
  useLayoutEffect(() => () => setOpen(false), []);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="btn">{label}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" sideOffset={8} collisionPadding={16} aria-label={label} className="z-dialog max-h-[var(--radix-popover-content-available-height)] w-60 overflow-y-auto rounded-panel bg-raised p-5 outline-none">{children}</Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function PoseMenu({ pose, onPose }: Pick<Props, "pose" | "onPose">) {
  return (
    <Menu label="Pose">
      <div role="group" aria-label="Pose" className="grid justify-items-start">
        {POSES.map((p) => <button key={p.id} type="button" aria-pressed={pose === p.id} onClick={() => onPose(p.id)} className="btn text-muted aria-pressed:text-ink">{p.name}</button>)}
      </div>
    </Menu>
  );
}
export function LightMenu({ appearance, scene, onStudio, lighting, onLighting, onDragStart, onDragEnd }: Omit<Props, "pose" | "onPose">) {
  const range = (label: string, key: keyof LightingSettings, min: number, max: number, step: number) => (
    <label className="grid text-small text-ink-soft">{label}
      <input type="range" min={min} max={max} step={step} value={lighting[key]} className="h-11 w-full accent-[var(--ink)]"
        onPointerDown={onDragStart} onPointerUp={onDragEnd} onPointerCancel={onDragEnd} onChange={(e) => onLighting({ [key]: Number(e.target.value) })} />
    </label>
  );
  return (
      <Menu label="Light">
        <div role="group" aria-label="Studio" className="mb-3 grid justify-items-start">
          {STUDIOS.map((a) => <button key={a.id} type="button" aria-pressed={studioOf(appearance, scene) === a.id} onClick={() => onStudio(a.id)} className="btn text-muted aria-pressed:text-ink">{a.name}</button>)}
        </div>
        <LensMenu />
        {range("Direction", "azimuth", -180, 180, 1)}
        {range("Height", "elevation", 0, 90, 1)}
        {range("Brightness", "intensity", 0.2, 2, 0.01)}
        {range("Softness", "softness", 0, 1, 0.01)}
      </Menu>
  );
}

export function ControlStrip({ pose, onPose, ...light }: Props) {
  return (
    <div role="toolbar" aria-label="Mannequin" className="flex gap-6 whitespace-nowrap">
      <button type="button" className="btn" onClick={() => stageControls()?.rotateBy(Math.PI / 4, true)}>Rotate</button>
      {VIEWS.filter((v) => v.id !== "threequarter").map((v) => <button key={v.id} type="button" data-testid={`view-${v.id}`} className="btn" onClick={() => stageControls()?.setView(v.id, true)}>{v.name}</button>)}
      <PoseMenu pose={pose} onPose={onPose} />
      <Link href="/body" data-testid="open-body" className="btn">Body</Link>
      <LightMenu {...light} />
      <Link href="/compare" data-testid="open-compare" className="btn">Compare</Link>
      <Link href="/breakdown" data-testid="open-breakdown" className="btn">Breakdown</Link>
      <Link href="/stylist" data-testid="open-stylist" className="btn">Stylist</Link>
    </div>
  );
}
