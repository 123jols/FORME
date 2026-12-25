"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ClosetForm } from "@/components/closet/ClosetForm";
import { toast } from "@/components/shell/toast";
import { IMAGE_TYPES } from "@/components/ui/image";
import { useClosetSpace, type NewClosetItem } from "@/state";
import { FromOutfit } from "./FromOutfit";
import { PutAway } from "./PutAway";

type Way = "photo" | "gallery" | "scan" | "product" | "paste" | "manual" | "inspiration" | "outfit";
const WAYS: { id: Way; name: string; note: string }[] = [
  { id: "photo", name: "Take a photo", note: "One piece on a plain surface works best" }, { id: "gallery", name: "Upload from gallery", note: "A photo you already have" },
  { id: "scan", name: "Scan multiple clothes", note: "Several pieces, confirmed one by one" }, { id: "product", name: "Import product image", note: "The shop's picture of something you own" },
  { id: "paste", name: "Paste image", note: "From the clipboard" }, { id: "manual", name: "Add manually", note: "Name, color and kind" },
  { id: "inspiration", name: "Import from inspiration", note: "Find the pieces of a fit first" }, { id: "outfit", name: "Add from existing outfit", note: "Pieces of a look that you really own" },
];
type Step = { at: "ways" } | { at: "form"; start?: Partial<NewClosetItem>; file?: File } | { at: "outfit" } | { at: "place"; drafts: NewClosetItem[] };

/** Three short steps: where it comes from, what it is, where it goes. `unitId` is the drawer the person was in. */
export function AddToWardrobe({ unitId, onDone }: { unitId?: string; onDone(): void }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ at: "ways" });
  const file = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const place = (drafts: NewClosetItem[]) => (drafts.length ? setStep({ at: "place", drafts }) : onDone());

  const paste = async () => {
    try {
      for (const entry of await navigator.clipboard.read()) {
        const type = entry.types.find((t) => IMAGE_TYPES.includes(t));
        if (type) return setStep({ at: "form", file: new File([await entry.getType(type)], "pasted", { type }) });
      }
      toast("There is no picture in the clipboard. Copy one first.");
    } catch { toast("The browser did not allow reading the clipboard. Use Upload from gallery instead."); }
  };
  const go = (w: Way) => {
    if (w === "photo") camera.current?.click();
    else if (w === "gallery" || w === "product" || w === "scan") file.current?.click();
    else if (w === "paste") void paste();
    else if (w === "manual") setStep({ at: "form" });
    else if (w === "outfit") setStep({ at: "outfit" });
    else router.push("/import");
  };
  const back = <button type="button" className="btn mb-4 text-muted" onClick={() => setStep({ at: "ways" })}>Another way</button>;

  if (step.at === "form") return <>{back}<ClosetForm start={step.start} file={step.file} onDraft={(d) => place([d])} /></>;
  if (step.at === "outfit") return <>{back}<FromOutfit onPick={place} /></>;
  if (step.at === "place") return <PutAway drafts={step.drafts} first={unitId} onDone={(where) => { useClosetSpace.getState().focus(null); useClosetSpace.getState().setOpen(where || null); onDone(); }} />;
  const chosen = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setStep({ at: "form", file: f }); };
  return (
    <>
      <input ref={file} type="file" data-testid="scan-file" accept={IMAGE_TYPES} aria-label="Photo of your clothes" tabIndex={-1} className="sr-only" onChange={chosen} />
      <input ref={camera} type="file" accept={IMAGE_TYPES} capture="environment" aria-label="Take a photo" tabIndex={-1} className="sr-only" onChange={chosen} />
      <ul>{WAYS.map((w) => (
        <li key={w.id} className="rule-b"><button type="button" data-testid={`add-${w.id}`} onClick={() => go(w.id)} className="group grid min-h-16 w-full content-center text-left"><span className="underline-offset-4 group-hover:underline">{w.name}</span><span className="text-small text-muted">{w.note}</span></button></li>
      ))}</ul>
    </>
  );
}
