"use client";
import Link from "next/link";
import { useStudio } from "@/state";
import { LightMenu, Menu, PoseMenu } from "./ControlStrip";
import { exportImage } from "./actions";

/** On a phone: everything that is not needed all the time. */
export function StudioMore({ onPieces }: { onPieces(): void }) {
  const s = useStudio();
  return (
    <Menu label="More">
      <div className="grid justify-items-start">
        <button type="button" data-testid="studio-pieces" className="btn" onClick={onPieces}>Colours and fit</button>
        <PoseMenu pose={s.outfit.pose} onPose={s.setPose} />
        <LightMenu appearance={s.outfit.appearance} scene={s.scene} onStudio={s.setStudio} lighting={s.lighting} onLighting={s.setLighting} onDragStart={s.begin} onDragEnd={s.commit} />
        <Link href="/breakdown" data-testid="open-breakdown" className="btn">Outfit Breakdown</Link>
        <Link href="/photoshoot" className="btn">Photoshoot</Link>
        <button type="button" className="btn" onClick={() => void exportImage(false)}>Save a picture</button>
      </div>
    </Menu>
  );
}
