"use client";
import { useEffect, useState } from "react";
import type { BlobRef, ImportDraft, ImportJob } from "@/contracts";
import { hydrateAll, putBlob } from "@/state";
import { Choose } from "@/components/shop/Choose";
import { JobList } from "@/components/shop/JobList";
import { MiniCloset } from "@/components/shop/MiniCloset";
import { NeedsPicture } from "@/components/shop/NeedsPicture";
import { Review } from "@/components/shop/Review";
import { SizeTable } from "@/components/shop/SizeTable";
import { Start } from "@/components/shop/Start";
import { Working } from "@/components/shop/Working";

const no = () => {}, at = "2026-12-25T08:00:00.000Z";
/** TEMPORARY, creative only. Deleted once the real store carries these screens. */
export function Lab() {
  const [img, setImg] = useState<BlobRef | null>(null), [draft, setDraft] = useState<ImportDraft | null>(null), [unit, setUnit] = useState<string | null>("drawer-1"), [s, setS] = useState("start");
  useEffect(() => { void (async () => {
    await hydrateAll(); setS(new URLSearchParams(location.search).get("s") ?? "start");
    const c = document.createElement("canvas"); c.width = 540; c.height = 1100; const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, 540, 1100); g.fillStyle = "#eceae6"; g.fillRect(0, 60, 540, 560); g.fillStyle = "#6b4a36"; g.fillRect(150, 140, 240, 380); g.fillRect(70, 150, 110, 160); g.fillRect(360, 150, 110, 160);
    g.fillStyle = "#222"; g.font = "30px sans-serif"; g.fillText("Fixture oversized tee", 24, 690); g.fillText("P399", 24, 740);
    const ref = await putBlob(await new Promise<Blob>((r) => c.toBlob((b) => r(b!)))); setImg(ref);
    setDraft({ item: { name: "Fixture oversized tee", image: ref, colors: ["#6b4a36"], slot: "top", type: "T-shirt", size: "L" }, notes: ["The seller's name could not be read."], found: [{ id: "a", file: 0, box: [0.1, 0.1, 0.8, 0.42], type: "T-shirt", slot: "top", confidence: 0.8 }],
      product: { url: "https://example.com/p", shopName: "Example shop", currency: "PHP", prices: [{ amount: 399, at, source: "screenshot" }], variants: [{ id: "b", name: "Brown", hex: "#6b4a36" }, { id: "k", name: "Black", hex: "#1c1c1c" }, { id: "w", name: "Cream", hex: "#efe9dc" }], variantId: "b", sizes: ["S", "M", "L", "XL"], images: [], sources: { name: "screenshot", price: "screenshot", sizes: "screenshot" }, importedAt: at, history: [] } });
  })(); }, []);
  if (!img || !draft) return null;
  const job = (state: ImportJob["state"], p: Partial<ImportJob> = {}): ImportJob => ({ id: state, state, files: [img], createdAt: at, updatedAt: at, ...p });
  return (
    <div className="fixed inset-0 z-notice overflow-y-auto bg-raised px-5 pt-6 md:left-auto md:w-[520px] md:px-10 md:pt-10">
      {s === "start" && <Start busy={false} error={null} onError={no} onLink={no} onFiles={no} onCode={no} onManual={no} />}
      {s === "needs" && <NeedsPicture shop="Shopee" why="not-connected" url="https://shopee.ph/x" onFiles={no} onManual={no} onRetry={no} />}
      {s === "choose" && <Choose job={job("ready", { draft })} busy={false} onDone={no} />}
      {s === "working" && <Working job={job("reading")} onCancel={no} onRetry={no} onManual={no} />}
      {s === "failed" && <Working job={job("failed")} onCancel={no} onRetry={no} onManual={no} />}
      {s === "review" && <Review draft={draft} trying={false} onTry={no} onAdjust={no} onMore={no} onStore={no} onLater={no} onSizes={no} error={null} busy={false} onPatch={(p) => setDraft({ ...draft, item: { ...draft.item, ...p.item }, product: { ...draft.product, ...p.product } })}>form</Review>}
      {s === "jobs" && <JobList jobs={[job("ready", { draft }), job("cutout"), job("queued"), job("failed", { error: "This picture is too blurry to read." })]} onOpen={no} onCancel={no} onRetry={no} onRemove={no} />}
      {s === "size" && <SizeTable measures={["chest", "shoulder", "length", "sleeve"]} chart={{ unit: "cm", measure: null, source: "screenshot", rows: [{ size: "M", values: { chest: 56, length: 70 } }, { size: "L", values: { chest: 59, length: 72, sleeve: 24 } }] }} onChange={no} />}
      {s === "closet" && <MiniCloset value={unit} color="#6b4a36" onPick={setUnit} />}
    </div>
  );
}
