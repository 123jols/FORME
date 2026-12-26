"use client";
import { useMemo } from "react";
import { MobileTop } from "@/components/shell/Nav";
import { useStageOverrides } from "@/components/shell/stage-view";
import { usePhone } from "@/components/ui/use-phone";
import { modelOf } from "@/lib/body";
import { useStudio } from "@/state";
import { ModelChoice } from "./ModelChoice";

/** Screen 1: which mannequin to start from. */
export function Create({ onDone }: { onDone(): void }) {
  const phone = usePhone(), body = useStudio((s) => s.body), chooseModel = useStudio((s) => s.chooseModel), model = modelOf(body);
  useStageOverrides(useMemo(() => ({
    // Until one is chosen the mannequin of before stands there, in its clothes.
    ...(body.model ? { figures: [{ id: "main", items: [], measurements: body.measurements, model: body.model, finish: body.finish, pose: "relaxed" as const }] } : {}),
    camera: { focal: 85, framing: "full" as const, orthographic: false },
    insets: phone ? { top: 168, right: 0, bottom: 48 + 132, left: 0 } : { top: 190, right: 0, bottom: 136, left: 0 },
  }), [phone, body]));
  return (
    <main className="pointer-events-none [&_button]:pointer-events-auto [&_a]:pointer-events-auto">
      <div className="fixed inset-x-0 top-0 z-chrome px-4 md:hidden"><MobileTop title="Body" back="/studio" /></div>
      <div className="fixed inset-x-0 top-[calc(56px+var(--safe-top))] z-chrome grid gap-1 px-4 text-center md:top-[88px]">
        <h1 className="font-display text-headline">Create your mannequin</h1>
        <p className="text-ink-soft">Personalize your fit.</p>
      </div>
      <div className="fixed inset-x-0 bottom-[calc(48px+var(--safe-bottom))] z-chrome grid justify-items-center gap-3 px-4 pb-4 md:bottom-4">
        <ModelChoice model={model} onChoose={chooseModel} className="[&>*]:pointer-events-auto" />
        <button type="button" data-testid="body-customize" className="btn btn-solid relative" onClick={() => { if (!body.model) chooseModel(model); onDone(); }}>Customize My Body</button>
      </div>
    </main>
  );
}
