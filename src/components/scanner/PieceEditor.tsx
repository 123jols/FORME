"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProviderError } from "@/ai/providers/types";
import type { Box4 } from "@/ai/vision/detect";
import { TAGGER } from "@/ai/vision/model";
import type { Reading } from "@/ai/vision/calls";
import type { View } from "@/ai/vision/desk";
import { allowRecognise, mayRecognise } from "@/ai/vision/recognise";
import { takePhoto } from "@/ai/vision/intake";
import { ADVICE, type Problem } from "@/ai/vision/quality";
import type { VisionSession } from "@/ai/vision/session";
import type { ClothKind } from "@/ai/fit/atlas";
import { findGarments } from "@/ai/vocab";
import { CropBox } from "@/components/shop/CropBox";
import { IMAGE_TYPES } from "@/components/ui/image";
import type { PhotoView } from "@/contracts";
import { sameLook } from "@/ai/vision/hash";
import { putBlob, useGarments, useLibrary, type NewClosetItem } from "@/state";
import { PhotoCloth, usePhotoFit } from "./PhotoCloth";
import { PrintEditor, type CutView, type PrintDraft } from "./PrintEditor";
import { ScanDetails } from "./ScanDetails";
import { similarShape } from "./similar";
import { useUrl } from "./use-url";

const VIEWS: { id: PhotoView; name: string }[] = [{ id: "front", name: "Front" }, { id: "back", name: "Back" }, { id: "left", name: "Left side" }, { id: "right", name: "Right side" }, { id: "detail", name: "Fabric detail" }, { id: "label", name: "Size label" }];
const WHOLE: Box4 = [0, 0, 1, 1];

const mb = (n: number) => `${Math.round(n / 1e6)} MB`;

const cap = (s: string) => { const t = s.trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const similarSlot = (type: string) => findGarments(type)[0]?.slot;
/** Turns a frame along with the picture, a quarter clockwise. */
const turned = ([x, y, w, h]: Box4): Box4 => [1 - y - h, x, h, w];
const REPEATS = ["Stripes", "Check", "Floral", "Camouflage", "Dots", "All-over pattern"];
let views = 0;
interface Props { photo: File; box?: Box4; vision: VisionSession; confirm: string; onDone(d: NewClosetItem): void; onSkip?(): void }

/** One garment: check the cutout, correct what was read, lift the print, add more photos. */
export function PieceEditor({ photo, box: startBox, vision, confirm, onDone, onSkip }: Props) {
  const { garments } = useGarments(), closet = useLibrary((s) => s.closet);
  const [view, setView] = useState<View>(() => ({ file: photo, turns: 0, box: startBox ?? WHOLE })), [frame, setFrame] = useState<Box4>(startBox ?? WHOLE), [framing, setFraming] = useState<Blob | null>(null);
  const [opened, setOpened] = useState<{ id: string; view: View; photo: Blob; problems: Problem[] } | null>(null);
  const [cut, setCut] = useState<(CutView & { cutOff: boolean }) | null>(null), [keep, setKeep] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [value, setValue] = useState<Partial<NewClosetItem>>({ name: "", slot: "top", colors: [], season: [], occasions: [] });
  const mine = useRef(new Set<string>()), print = useRef<PrintDraft | null>(null), printFrame = useRef<Box4 | null>(null);
  const [extra, setExtra] = useState<Partial<Record<PhotoView, File>>>({});
  const [busy, setBusy] = useState<string | null>("Opening the photo"), [bytes, setBytes] = useState<{ loaded: number; total: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null), [tagger, setTagger] = useState(mayRecognise);
  const cutUrl = useUrl(cut?.cutout), wholeUrl = useUrl(opened?.photo), frameUrl = useUrl(framing);
  const fit = usePhotoFit(value.garmentId, cut, extra.back, vision), shape = garments.find((g) => g.id === value.garmentId)?.name ?? null;

  // Opens, cuts out and measures whenever the picture changes. Names are asked for only after the download was agreed to.
  useEffect(() => {
    const stop = new AbortController(), id = `v${++views}`;
    const o = { signal: stop.signal, onDownload: (loaded: number, total: number | null) => setBytes({ loaded, total }), onStage: () => setBytes(null) };
    (async () => {
      setError(null); setReading(null); setCut(null); setBusy("Opening the photo");
      try {
        const first = await vision.call("open", [id, view], o);
        if (stop.signal.aborted) return;
        setOpened({ id, view, ...first }); setBusy("Removing the background");
        const { found, ...rest } = await vision.call("cut", [id, view], o);
        if (stop.signal.aborted) return;
        setCut({ id, view, photo: first.photo, width: first.width, height: first.height, ...rest });
        setKeep(!found);
        if (!found) setError("The garment could not be told apart from the background, so the photo stays as it is. A plain surface works best.");
        setBusy(tagger ? "Reading the garment" : "Measuring colors");
        const r = await vision.call("read", [id, view, tagger], o).catch(async (e: unknown) => {
          if (stop.signal.aborted || !tagger) throw e;
          setError(e instanceof ProviderError ? e.message : "The details could not be read. Fill them in by hand.");
          return vision.call("read", [id, view, false], { signal: stop.signal });
        });
        if (!stop.signal.aborted) setReading(r);
      } catch (e) { if (!stop.signal.aborted) setError(e instanceof ProviderError ? e.message : "The picture could not be worked on. Fill in the details by hand."); }
      if (!stop.signal.aborted) { setBusy(null); setBytes(null); }
    })();
    return () => stop.abort();
  }, [view, vision, tagger]);

  // What the person typed always wins over what was read.
  const change = (p: Partial<NewClosetItem>) => { Object.keys(p).forEach((k) => mine.current.add(k)); setValue((v) => ({ ...v, ...p })); };
  useEffect(() => {
    if (!reading) return;
    const { tags, colors, colorName, slot, fabric, hash } = reading, kind = tags?.kind;
    const read: Partial<NewClosetItem> = { colors, imageHash: hash, ...(kind && slot ? { slot, type: kind.type, category: kind.category, name: cap(`${colorName} ${kind.type}`) } : {}), ...(fabric ? { fabric } : {}), pattern: tags?.pattern, sleeve: tags?.sleeve, neckline: tags?.neckline };
    setValue((v) => {
      const next: Partial<NewClosetItem> = { ...v, ...Object.fromEntries(Object.entries(read).filter(([k, x]) => x !== undefined && !mine.current.has(k))) };
      return mine.current.has("garmentId") ? next : { ...next, garmentId: similarShape(next, garments) };
    });
  }, [reading, garments]);

  const twin = useMemo(() => closet.find((c) => sameLook(c.imageHash, reading?.hash)), [closet, reading]);
  const from = (k: string, phrase: string) => (reading && !mine.current.has(k) && (value as Record<string, unknown>)[k] ? { [k]: phrase } : {});
  // eslint-disable-next-line react-hooks/refs -- `mine` changes only together with `value`
  const sources = { ...from("colors", "Measured from the photo"), ...from("category", "Suggested from the photo"), ...from("fabric", "Suggested from the photo, not certain"), ...from("pattern", "Suggested from the photo"), ...from("sleeve", "Suggested from the photo"), ...from("neckline", "Suggested from the photo") };
  // eslint-disable-next-line react-hooks/refs -- as above
  const check = [...(reading?.tags && !reading.tags.sure && !mine.current.has("category") ? ["category"] : [])];

  /** The photo on the garment's flat texture. An all-over pattern is part of it, so it is not laid over it a second time. */
  async function cloth(): Promise<NewClosetItem["photoCloth"]> {
    const { template, sides } = fit;
    if (!template || !value.garmentId || !(sides.front || sides.back)) return undefined;
    setBusy("Laying the photo onto the garment");
    const kind: ClothKind = REPEATS.includes(value.pattern ?? "") ? "repeat" : value.pattern === "Tie-dye" || (!printFrame.current && (reading?.print.share ?? 0) > 0.35) ? "once" : "plain";
    const side = (s: typeof sides.front, print: Box4 | null) => (s ? { id: s.id, view: s.view, marks: s.found.marks, outline: s.found.outline, print } : undefined);
    const f = side(sides.front, printFrame.current), b = side(sides.back, null), made = await vision.call("atlas", [template, { ...(f ? { front: f } : {}), ...(b ? { back: b } : {}) }, kind, 2048]);
    if (print.current?.repeat) print.current = null;
    return made ? { garmentId: value.garmentId, atlas: await putBlob(made.atlas), base: made.base, seen: made.seen, marks: { ...(sides.front ? { front: sides.front.found.marks } : {}), ...(sides.back ? { back: sides.back.found.marks } : {}) } } : undefined;
  }
  async function finish() {
    const name = value.name?.trim() || value.category?.trim() || value.type;
    if (!name) { setError("Give it a name, such as washed black tee."); return; }
    if (!cut) return;
    setBusy("Saving the pictures"); setError(null);
    try {
      const photos: Partial<Record<PhotoView, Awaited<ReturnType<typeof putBlob>>>> = {};
      for (const [view, blob] of Object.entries(extra)) photos[view as PhotoView] = await putBlob(blob);
      const p = print.current, original = await putBlob(photo), image = await putBlob(keep ? cut.photo : cut.cutout), photoCloth = await cloth();
      onDone({
        ...value, name, slot: value.slot ?? "top", type: value.type ?? value.category ?? name, colors: value.colors ?? [], season: value.season ?? [], occasions: value.occasions ?? [], image, original,
        ...(Object.keys(photos).length ? { photos } : {}), ...(photoCloth ? { photoCloth } : {}), ...(p ? { print: { image: await putBlob(p.blob), side: p.side, x: p.x, y: p.y, scale: p.scale, rotate: p.rotate, repeat: p.repeat } } : {}),
      });
    } catch { setError("There was no room to store the pictures in this browser."); setBusy(null); }
  }
  async function startFraming() {
    try { const { photo } = await vision.call("open", ["frame", { ...view, box: WHOLE }]); setFrame(view.box); setFraming(photo); } catch { setError("The photo could not be opened for cropping."); }
  }
  async function add(view: PhotoView, file: File | undefined) {
    if (!file) return;
    try { const photo = await takePhoto(file); setExtra((x) => ({ ...x, [view]: photo })); } catch (e) { setError(e instanceof Error ? e.message : "That picture could not be read."); }
  }
  const notes = [...(opened?.problems ?? []), ...(cut?.cutOff ? ["cut-off" as const] : [])], clothes = value.slot === "top" || value.slot === "outerwear" || value.slot === "bottom";
  const guess = reading?.tags?.pattern === "Print" || (reading?.print.box && reading.print.share < 0.35) ? "print" : reading && [...REPEATS, "Tie-dye"].includes(reading.tags?.pattern ?? "") ? "pattern" : "none";

  const front = fit.sides.front?.found, on = useMemo(() => (fit.template && front ? { template: fit.template, marks: front } : null), [fit.template, front]);

  return (
    <div className="grid gap-8">
      <section aria-label="Your picture" className="grid gap-3">
        {framing && frameUrl ? <CropBox url={frameUrl} box={frame} label="garment" suggestions={startBox && !view.turns ? [startBox] : []} className="max-h-[46dvh]" onChange={([x, y, w, h]) => setFrame([x, y, w, h])} />
          : <div className="grid min-h-60 place-items-center bg-surface">
            {/* eslint-disable-next-line @next/next/no-img-element -- blob URL */}
            {(keep ? wholeUrl : cutUrl) ? <img src={(keep ? wholeUrl : cutUrl) as string} alt={keep ? "Your photo" : "Your garment without its background"} data-testid="scan-cutout" className="max-h-[46dvh] max-w-full p-4" /> : wholeUrl ? <img src={wholeUrl} alt="Your photo" className="max-h-[46dvh] max-w-full p-4 opacity-50" /> : null}
          </div>}
        <div className="flex flex-wrap gap-x-6">
          {framing ? <><button type="button" className="btn btn-solid" onClick={() => { setView((v) => ({ ...v, box: frame })); setFraming(null); }}>Use this part</button><button type="button" className="btn" onClick={() => setFraming(null)}>Cancel</button></> : <>
            <button type="button" className="btn" disabled={!opened || !!busy} onClick={() => void startFraming()}>Crop</button>
            <button type="button" className="btn" disabled={!opened} onClick={() => setView((v) => ({ ...v, turns: (v.turns + 1) % 4, box: turned(v.box) }))}>Turn</button>
            <button type="button" className="btn text-muted aria-pressed:text-ink" aria-pressed={keep} disabled={!cut} onClick={() => setKeep((k) => !k)}>Keep the background</button></>}
        </div>
        {busy && <p role="status" className="text-small text-ink-soft">{busy}{bytes && <span className="measure text-muted"> {(bytes.loaded / 1e6).toFixed(1)}{bytes.total ? ` of ${(bytes.total / 1e6).toFixed(1)}` : ""} MB</span>}</p>}
        {notes.map((n) => <p key={n} className="text-small text-ink-soft">{ADVICE[n]}</p>)}
        {twin && <p role="status" className="text-small text-accent">This looks like {twin.name}, which is already in your wardrobe. Add it only if you own two.</p>}
        {error && <p role="alert" className="text-small text-danger">{error}</p>}
      </section>

      {!tagger && cut && (
        <section aria-label="Suggestions" className="grid gap-2">
          <p className="text-small text-ink-soft">FORME can suggest the kind, sleeves, neckline and pattern on this device. Once, your browser downloads {mb(TAGGER.weightBytes)}. Your photo stays here.</p>
          <button type="button" data-testid="scan-suggest" className="btn justify-self-start underline" disabled={!!busy} onClick={() => { allowRecognise(); setTagger(true); }}>Suggest the details</button>
        </section>
      )}
      {reading?.tags && !reading.tags.kind && <p className="text-small text-ink-soft">No clothing was recognised in this picture. Fill in what it is.</p>}
      {reading?.tags && !reading.tags.sure && reading.tags.others.length > 0 && (
        <p className="text-small text-ink-soft">Or is it a {reading.tags.others.slice(0, 3).map((k, i) => <span key={k.id}>{i ? ", " : ""}<button type="button" className="underline underline-offset-4" onClick={() => change({ category: k.category, type: k.type, slot: similarSlot(k.type) ?? value.slot, name: cap(`${reading.colorName} ${k.type}`), garmentId: similarShape({ ...value, slot: similarSlot(k.type) ?? value.slot, type: k.type }, garments) })}>{k.type}</button></span>)}?</p>
      )}
      <ScanDetails value={value} onChange={change} sources={sources} check={check} />
      {clothes && cut && reading && <PrintEditor key={cut.id} cut={cut} vision={vision} found={reading.print.box} color={value.colors?.[0] ?? "#c7c3ba"} start={guess} on={on} onChange={(p, box) => { print.current = p; printFrame.current = box; }} />}
      {clothes && reading && <PhotoCloth fit={fit} shape={shape} />}
      <section aria-label="More photos" className="grid gap-1">
        <h3 className="text-small text-ink-soft">More photos, if you like</h3>
        <div className="flex flex-wrap gap-x-5">{VIEWS.map((v) => <label key={v.id} className={`btn cursor-pointer focus-within:outline-1 ${extra[v.id] ? "text-ink underline" : "text-muted"}`}>{v.name}<input type="file" accept={IMAGE_TYPES} data-testid={`scan-photo-${v.id}`} className="sr-only" onChange={(e) => { void add(v.id, e.target.files?.[0]); e.target.value = ""; }} /></label>)}</div>
        <p className="text-small text-muted">Kept with the garment, so you can look at every side. They stay on this device{Object.keys(extra).length ? `. ${Object.keys(extra).length} added` : ""}.</p>
      </section>
      <div className="flex flex-wrap items-center gap-6">
        <button type="button" data-testid="item-confirm" className="btn btn-solid" disabled={!cut || busy === "Saving the pictures" || busy === "Laying the photo onto the garment"} onClick={() => void finish()}>{confirm}</button>
        {onSkip && <button type="button" className="btn text-muted" onClick={onSkip}>Leave this one out</button>}
      </div>
    </div>
  );
}
