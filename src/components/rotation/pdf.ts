import { collectAssets, createPosterConfig, exportLookbook } from "@/components/poster";
import { stageControls, useStageView, type StageOverrides } from "@/components/shell/stage-view";
import type { GarmentDef, Outfit } from "@/contracts";
import { useStudio } from "@/state";

const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
/** One page per look. Each is put on the mannequin and photographed in turn; the overlay's own figure comes back afterwards. */
export async function lookbookPdf(looks: Outfit[], garments: GarmentDef[], signal: AbortSignal, onPage: (done: number, of: number) => void): Promise<Blob> {
  const stage = stageControls(), before = useStageView.getState().overrides, { body } = useStudio.getState();
  if (!stage) throw new Error("The mannequin is still loading. Try again in a moment.");
  const wear = async (look: Outfit) => {
    const mine: StageOverrides = { ...before, layout: "single", figures: [{ id: "main", items: look.items, pose: look.pose, measurements: body.measurements, model: body.model, finish: body.finish }] };
    useStageView.setState({ overrides: mine });
    // React hands the new outfit to the stage in the next frame; only then is there something to wait for.
    await frame(); await frame(); await stage.ready();
    signal.throwIfAborted();
  };
  try {
    return await exportLookbook(looks.map((l) => createPosterConfig(l, garments)), async (page, i) => { await wear(looks[i]); return collectAssets(stage, page, { signal }); }, onPage);
  } finally { useStageView.setState({ overrides: before }); }
}
