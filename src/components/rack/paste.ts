"use client";
import { create } from "zustand";
import { ProviderError } from "@/ai/providers/types";
import { asKind, quickScan } from "@/ai/vision/quick";
import { ADVICE } from "@/ai/vision/quality";
import { findGarments } from "@/ai/vocab";
import { canPrepare, wearPiece } from "@/components/closet/photo-wear";
import { toast } from "@/components/shell/toast";
import type { ClothesCategory, ProductInfo, Slot } from "@/contracts";
import { isWearable, getGarments, useLibrary, useRackStore, type NewClosetItem } from "@/state";
import { useGarmentStore } from "@/state/garments";

/** What the shop's page already said about it. */
export interface Known { name?: string; type?: string; slot?: Slot; size?: string; product: ProductInfo }
/** A picture on its way to becoming a piece. `error`: it did not become one. */
export interface Taking { picture: Blob; error: string | null; /** Bytes of a model that is being fetched, once. */ bytes: number | null }
export const useTaking = create<{ now: Taking | null }>(() => ({ now: null }));

type Plain = { slot: Slot; type: string };
const PLAIN: Record<ClothesCategory, Plain> & Record<string, Plain> = {
  shirts: { slot: "top", type: "shirt" }, hoodies: { slot: "top", type: "hoodie" }, dresses: { slot: "top", type: "dress" }, jackets: { slot: "outerwear", type: "jacket" },
  pants: { slot: "bottom", type: "trousers" }, shorts: { slot: "bottom", type: "shorts" }, blouses: { slot: "top", type: "blouse" }, jeans: { slot: "bottom", type: "jeans" }, skirts: { slot: "bottom", type: "skirt" }, bags: { slot: "accessory", type: "bag" }, shoes: { slot: "shoes", type: "shoes" }, accessories: { slot: "accessory", type: "accessory" },
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The rack that is open is the last hint when neither the picture nor the shop says what it is. */
function openCategory(): ClothesCategory { const c = useRackStore.getState().category; return c === "all" || c === "outfits" || c === "favorites" ? "shirts" : c; }

let job: AbortController | null = null;
export function stopTaking() { job?.abort(); job = null; useTaking.setState({ now: null }); }

let line: Promise<void> = Promise.resolve();
/** Several pictures come one after the other, so a second paste never throws the first away. */
export const takePicture = (file: File, known?: Known): Promise<void> => (line = line.then(() => take(file, known)));

/** One picture in, one piece on the rack. Nothing is asked; everything that is guessed can be changed afterwards. It is saved at once, so a reload loses nothing. */
async function take(file: File, known?: Known): Promise<void> {
  const mine = (job = new AbortController());
  const show = (p: Partial<Taking>) => { if (job === mine) useTaking.setState((s) => ({ now: { picture: file, error: null, bytes: null, ...s.now, ...p } })); };
  useTaking.setState({ now: null }); show({});
  try {
    const { garments } = await getGarments();
    const scan = await quickScan(file, { signal: mine.signal, garments, onDownload: (n) => show({ bytes: n }), onStep: () => show({ bytes: null }), onCut: (picture) => show({ picture }) });
    if (mine.signal.aborted) return;
    const told = known ? findGarments(`${known.type ?? ""} | ${known.name ?? ""}`)[0] : undefined, colour = scan.item.name.replace(/ piece$/i, "");
    let item: NewClosetItem = scan.item;
    if (!item.type) {
      const kind = scan.kinds[0], plain = PLAIN[openCategory()];
      item = { ...item, ...(kind ? asKind(kind, colour) : told ? { slot: told.slot, type: told.label, name: cap(`${colour} ${told.label}`) } : { ...plain, name: cap(`${colour} ${plain.type}`) }) };
    }
    if (known) item = { ...item, status: "want", product: known.product, ...(known.name ? { name: known.name.slice(0, 120) } : {}), ...(known.size ? { size: known.size } : {}) };
    const saved = useLibrary.getState().addClosetItem(item);
    useRackStore.getState().lead(saved.id);
    useTaking.setState({ now: null }); job = null;
    const undo = () => { useRackStore.getState().takeOff(saved.id); useLibrary.getState().removeClosetItem(saved.id); };
    toast(scan.cutout ? [`On your rack: ${saved.name}.`, ...scan.problems.slice(0, 1).map((p) => ADVICE[p])].join(" ") : "The background could not be removed. A photo on a plain wall or floor works better.", { action: { label: scan.cutout ? "Undo" : "Remove", run: undo } });
    // Its shape is made next. It only comes forward; putting it on is the person's own press.
    if (scan.cutout && canPrepare(saved)) wearPiece(saved.id, { again: true, put: (id) => { const c = useLibrary.getState().closet.find((x) => x.id === id); return !!c && isWearable(c, useGarmentStore.getState().byId); }, onWorn: () => {} });
  } catch (e) {
    if (mine.signal.aborted) return;
    if (!(e instanceof ProviderError)) console.error(e);
    show({ error: e instanceof ProviderError ? e.message : "That picture could not be read. Try another one.", bytes: null });
  }
}
