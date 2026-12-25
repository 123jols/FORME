"use client";
import { stageControls } from "@/components/shell/stage-view";
import { toast } from "@/components/shell/toast";
import type { BlobRef, SavedLook } from "@/contracts";
import { putBlob, useRackStore, useStudio } from "@/state";

/** Save what is on the mannequin, a preview included. A missing picture never blocks saving. */
export async function saveLook(o: { name?: string; asNew?: boolean } = {}): Promise<SavedLook> {
  let thumb: BlobRef | undefined;
  try {
    const stage = stageControls();
    if (stage) thumb = await putBlob(await stage.capture({ width: 720, height: 960, view: "front", framing: "full" }));
  } catch (e) { console.warn("Look saved without a picture", e); }
  const look = useRackStore.getState().saveLook({ ...o, thumb });
  toast(thumb ? `${look.name} is in your lookbook` : `${look.name} is saved, without a picture`);
  return look;
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
export const fileName = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "look";

export async function exportImage(transparent: boolean) {
  const stage = stageControls();
  if (!stage) { toast("The mannequin is still loading. Try again in a moment.", { tone: "error" }); return; }
  try {
    download(await stage.capture({ width: 1080, height: 1920, framing: "full", transparent }), `forme-${fileName(useStudio.getState().outfit.name)}.png`);
  } catch { toast("The image could not be made. Try again.", { tone: "error" }); }
}
