"use client";
import * as Popover from "@radix-ui/react-popover";
import Link from "next/link";
import { useLayoutEffect, useState } from "react";
import { stageControls } from "@/components/shell/stage-view";
import { LightMenu, PoseMenu } from "@/components/studio/ControlStrip";
import { ExportMenu } from "@/components/studio/ExportMenu";
import { VIEWS } from "@/data/studio";
import { useRackStore, useStudio } from "@/state";

/** Everything that is not choosing, browsing or wearing. */
export function More({ onFitCheck, onTest }: { onFitCheck(): void; onTest(): void }) {
  const [open, setOpen] = useState(false), s = useStudio();
  useLayoutEffect(() => () => setOpen(false), []);
  // The other screens show the outfit, so what is being tried comes along. Undo takes it back.
  const keep = () => { useRackStore.getState().wear(); setOpen(false); };
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger data-testid="rack-more" className="btn">More</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content side="top" align="end" sideOffset={8} collisionPadding={16} aria-label="More" className="z-dialog grid max-h-[var(--radix-popover-content-available-height)] min-w-48 justify-items-start overflow-y-auto rounded-panel border border-line bg-raised px-5 py-2 outline-none">
          <button type="button" data-testid="fit-check-start" disabled={!s.outfit.items.length && !useRackStore.getState().seen} className="btn" onClick={() => { keep(); onFitCheck(); }}>Fit Check</button>
          <div role="group" aria-label="Turn the mannequin" className="flex gap-x-4 md:hidden">{VIEWS.filter((v) => v.id !== "threequarter").map((v) => <button key={v.id} type="button" className="btn" onClick={() => stageControls()?.setView(v.id, true)}>{v.name}</button>)}</div>
          <PoseMenu pose={s.outfit.pose} onPose={s.setPose} />
          <LightMenu appearance={s.outfit.appearance} scene={s.scene} onStudio={s.setStudio} lighting={s.lighting} onLighting={s.setLighting} onDragStart={s.begin} onDragEnd={s.commit} />
          <Link href="/body" data-testid="open-body" className="btn" onClick={keep}>Body and measurements</Link>
          <Link href="/compare" data-testid="open-compare" className="btn" onClick={keep}>Compare</Link>
          <Link href="/breakdown" data-testid="open-breakdown" className="btn" onClick={keep}>Outfit Breakdown</Link>
          <ExportMenu />
          <Link href="/import" data-testid="open-import" className="btn">Import a fit</Link>
          <Link href="/wishlist" className="btn">Wishlist</Link>
          <button type="button" data-testid="rack-test" className="btn text-muted" onClick={() => { setOpen(false); onTest(); }}>Test clothes</button>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
