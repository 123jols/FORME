"use client";
import { create } from "zustand";
import { z } from "zod";
import type {
  AppearanceId, BlobRef, BodyKey, BodyModel, BodyProfile, CameraSettings, GarmentDef, LightingSettings, LookSource, MannequinFinish, Outfit, OutfitItem,
  OutfitVersion, PoseId, SavedLook, SceneId, SilhouetteId, StudioId, ViewId,
} from "@/contracts";
import { DEFAULT_PROFILE } from "@/data/body";
import { builtInLook, DEFAULT_LOOK } from "@/data/looks";
import { DEFAULT_CAMERA, DEFAULT_LIGHTING, STUDIOS } from "@/data/studio";
import { resetBody, sameBody, withMeasurement, withModel, withShape, withSilhouette, withoutOverride } from "@/lib/body";
import { newId, nowIso } from "@/lib/id";
import { applyKeepingLocked, itemsKey, moveLayer, normalizeItem, patchItem, sameItem, takeOff, wear, type GarmentIndex, type ItemPatch } from "@/lib/outfit";
import { useGarmentStore } from "./garments";
import { nextLookNumber, releaseBlob, useLibrary } from "./library";
import { persistStore } from "./persist";
import { bodyProfileSchema, cameraSchema, lightingSchema, outfitSchema, sceneSchema, sourceSchema, versionSchema } from "./schema";

/** Everything undo and redo travel through. */
export interface StudioDoc { outfit: Outfit; body: BodyProfile; scene: SceneId | null; lighting: LightingSettings; camera: CameraSettings }
interface StudioData extends StudioDoc { /** the saved look being edited */ lookId: string | null; source: LookSource | null; baseline: string; versions: OutfitVersion[] }

export interface StudioState extends StudioData {
  hydrated: boolean;
  /** garmentId of the piece being edited */ selected: string | null;
  view: ViewId; past: StudioDoc[]; future: StudioDoc[]; dirty: boolean; gesture: StudioDoc | null;

  select(garmentId: string | null): void;
  /** Where the camera looks. The stage follows this and reports user rotation back. */ setView(v: ViewId): void;
  wear(g: GarmentDef, patch?: Partial<OutfitItem>): void;
  /** Layer it over what is there, for tops and outerwear. At most two per slot. */ wearOver(g: GarmentDef, patch?: Partial<OutfitItem>): void;
  /** One step out (1) or in (-1) among layered pieces of a slot. */ moveLayer(garmentId: string, step: 1 | -1): void;
  remove(garmentId: string): void;
  /** Wear it, or take it off when it is already on. */ toggle(g: GarmentDef, patch?: Partial<OutfitItem>): void;
  patchItem(garmentId: string, patch: ItemPatch): void;
  setControl(garmentId: string, control: string, value: number): void;
  toggleLock(garmentId: string): void;
  /** Replace the clothes and keep locked pieces, for remix and the stylist. */
  applyItems(items: OutfitItem[], o?: { ignoreLocks?: boolean; name?: string; source?: LookSource }): void;
  setOutfit(p: Partial<Pick<Outfit, "name" | "note" | "tags" | "occasions">>): void;
  setPose(p: PoseId): void; setAppearance(a: AppearanceId): void;
  setScene(s: SceneId | null): void; /** Appearance and set together, one undo step. */ setStudio(id: StudioId): void; setLighting(l: Partial<LightingSettings>): void; setCamera(c: Partial<CameraSettings>): void;

  // The body. Every action is one undo step and leaves clothes, looks and the outfit alone. Edits reach the active profile by themselves.
  /** Female, male or neutral starting geometry. Measures the person set stay. */ chooseModel(m: BodyModel): void;
  /** A starting shape of SHAPES[model]. Measures the person set stay. */ startFrom(s: SilhouetteId): void;
  setMeasure(k: BodyKey, v: number): void; /** Back to the estimate. */ clearOverride(k: BodyKey): void;
  /** For the older body panel; new screens use startFrom. */ setSilhouette(s: SilhouetteId): void; setFinish(f: MannequinFinish): void; resetBody(): void;
  /** Preferred fit, pose, camera, view and linked looks of this body. */ setBodyDetails(p: Partial<Pick<BodyProfile, "preferredFit" | "pose" | "camera" | "view" | "lookIds">>): void;
  /** Another saved body. Its pose and camera are not applied to the outfit. */ useProfile(p: BodyProfile): void;
  /** Before and after. markBody() when My Body opens and after Save My Body. Lives until the page is closed. */ bodyBefore: BodyProfile | null; comparingBody: boolean;
  markBody(): void; /** Shows the earlier body without changing anything. Read the body to draw with useShownBody(). */ compareBody(on: boolean): void;

  /** Around a continuous drag: every change in between becomes one undo step. */ begin(): void; commit(): void;
  /** Drop the changes made since begin(). */ cancel(): void;
  undo(): void; redo(): void;
  /** Internal: correct the outfit without an undo step or marking it changed. */ amend(o: Outfit): void;

  /** Open a starter, saved or received look. Undoable. Only a look from the library keeps its identity. */ load(look: Outfit | SavedLook, source?: LookSource): void;
  /** Update the open look, or create one. Thumbnail: putBlob(await stage.capture(...)). */
  save(o?: { name?: string; asNew?: boolean; thumb?: BlobRef }): SavedLook;
  saveVersion(label: string): OutfitVersion; restoreVersion(id: string): void; removeVersion(id: string): void;
}

const HISTORY = 100, VERSIONS_PER_LOOK = 20, VERSIONS = 200, COALESCE_MS = 700;
const docOf = (s: StudioDoc): StudioDoc => ({ outfit: s.outfit, body: s.body, scene: s.scene, lighting: s.lighting, camera: s.camera });
const sameDoc = (a: StudioDoc, b: StudioDoc) => a.outfit === b.outfit && a.body === b.body && a.scene === b.scene && a.lighting === b.lighting && a.camera === b.camera;
/** What belongs to a look. The body does not: it is the person's own. */
const fingerprint = (d: StudioDoc) => {
  const o = d.outfit, l = d.lighting, c = d.camera;
  return JSON.stringify([itemsKey(o.items), o.name, o.note ?? "", o.pose, o.appearance, o.tags, o.occasions, d.scene,
    l.azimuth, l.elevation, l.intensity, l.softness, c.focal, c.framing, c.orthographic]);
};
const garments = (): GarmentIndex => useGarmentStore.getState().byId;
const isSaved = (l: Outfit | SavedLook): l is SavedLook => "lighting" in l;

const FIRST: StudioDoc = { outfit: DEFAULT_LOOK, body: DEFAULT_PROFILE, scene: null, lighting: DEFAULT_LIGHTING, camera: DEFAULT_CAMERA };

export const useStudio = create<StudioState>((set, get) => {
  let lastKey = "", lastAt = 0;
  /** `key` joins quick repeats of the same change, for controls that never call begin() and commit(). */
  function edit(recipe: (d: StudioDoc) => Partial<StudioDoc>, key = ""): void {
    const s = get(), before = docOf(s), next = { ...before, ...recipe(before) };
    if (sameDoc(before, next)) return;
    const now = Date.now(), join = key !== "" && key === lastKey && now - lastAt < COALESCE_MS && s.past.length > 0;
    lastKey = key; lastAt = now;
    set({ ...next, dirty: fingerprint(next) !== s.baseline, future: [], ...(s.gesture || join ? {} : { past: [...s.past, before].slice(-HISTORY) }) });
  }
  const outfit = (p: (o: Outfit) => Partial<Outfit>, key?: string) => edit((d) => {
    const patch = p(d.outfit);
    return (Object.keys(patch) as (keyof Outfit)[]).every((k) => patch[k] === d.outfit[k]) ? {} : { outfit: { ...d.outfit, ...patch, updatedAt: nowIso() } };
  }, key);
  const body = (f: (b: BodyProfile) => BodyProfile, key?: string) => edit((d) => {
    const b = f(d.body);
    return sameBody(b, d.body) ? {} : { body: { ...b, updatedAt: nowIso() } };
  }, key);
  function travel(from: "past" | "future", to: "past" | "future"): void {
    get().commit();
    const s = get(), target = s[from].at(-1);
    if (!target) return;
    lastKey = "";
    // The restored body is the newest edit, or an older copy would win when profiles are compared.
    const bodyNow = target.body === s.body ? s.body : { ...target.body, updatedAt: nowIso() };
    set({
      ...target, body: bodyNow, [from]: s[from].slice(0, -1), [to]: [...s[to], docOf(s)], dirty: fingerprint(target) !== s.baseline,
      selected: target.outfit.items.some((i) => i.garmentId === s.selected) ? s.selected : null,
    } as Partial<StudioState>);
  }

  return {
    ...FIRST, lookId: null, source: { kind: "starter", id: DEFAULT_LOOK.id }, baseline: fingerprint(FIRST), versions: [],
    hydrated: false, selected: null, view: "front", past: [], future: [], dirty: false, gesture: null, bodyBefore: null, comparingBody: false,

    select: (selected) => set({ selected }),
    setView: (view) => set({ view }),
    wear: (g, patch) => outfit((o) => {
      const items = wear(o.items, g, garments(), patch);
      // Wearing what is already on is not a change, so it must not cost an undo step.
      return { items: items.length === o.items.length && items.every((i) => sameItem(i, o.items.find((x) => x.garmentId === i.garmentId))) ? o.items : items };
    }),
    wearOver: (g, patch) => outfit((o) => ({ items: wear(o.items, g, garments(), patch, true) })),
    moveLayer: (id, step) => outfit((o) => ({ items: moveLayer(o.items, id, step, garments()) })),
    remove(id) { outfit((o) => ({ items: o.items.some((i) => i.garmentId === id) ? takeOff(o.items, id) : o.items })); if (get().selected === id) set({ selected: null }); },
    toggle(g, patch) { if (get().outfit.items.some((i) => i.garmentId === g.id)) get().remove(g.id); else get().wear(g, patch); },
    patchItem: (id, p) => outfit((o) => ({ items: patchItem(o.items, id, p, garments()[id]) }), `item:${id}:${Object.keys(p).join()}`),
    setControl: (id, control, value) => outfit((o) => ({ items: patchItem(o.items, id, { controls: { [control]: value } }, garments()[id]) }), `control:${id}:${control}`),
    toggleLock: (id) => outfit((o) => ({ items: o.items.map((i) => (i.garmentId === id ? { ...i, locked: !i.locked } : i)) })),
    applyItems(items, o = {}) {
      const byId = garments(), next = items.map((i) => normalizeItem(i, byId[i.garmentId]));
      outfit((x) => ({ items: o.ignoreLocks ? next : applyKeepingLocked(x.items, next, byId), ...(o.name ? { name: o.name } : {}) }));
      if (o.source) set({ source: o.source });
    },
    setOutfit: (p) => outfit(() => p, `text:${Object.keys(p).join()}`),
    setPose: (pose) => outfit(() => ({ pose })),
    setAppearance: (appearance) => outfit(() => ({ appearance })),
    setStudio: (id) => edit((d) => {
      const s = STUDIOS.find((x) => x.id === id);
      if (!s || (s.scene === d.scene && s.appearance === d.outfit.appearance)) return {};
      return { scene: s.scene, outfit: s.appearance === d.outfit.appearance ? d.outfit : { ...d.outfit, appearance: s.appearance, updatedAt: nowIso() } };
    }),
    setScene: (scene) => edit(() => ({ scene })),
    setLighting: (l) => edit((d) => ({ lighting: { ...d.lighting, ...l } }), `light:${Object.keys(l).join()}`),
    setCamera: (c) => edit((d) => ({ camera: { ...d.camera, ...c } }), `camera:${Object.keys(c).join()}`),

    setMeasure: (k, v) => body((b) => withMeasurement(b, k, v), `measure:${k}`),
    clearOverride: (k) => body((b) => withoutOverride(b, k)),
    chooseModel: (m) => body((b) => withModel(b, m)),
    startFrom: (s) => body((b) => withShape(b, s)),
    setSilhouette: (s) => body((b) => (b.model ? withShape(b, s) : withSilhouette(b, s))),
    setBodyDetails: (p) => body((b) => ({ ...b, ...p })),
    markBody: () => set((s) => ({ bodyBefore: s.body, comparingBody: false })),
    compareBody: (on) => set((s) => ({ comparingBody: on && s.bodyBefore?.id === s.body.id })),
    setFinish: (finish) => body((b) => ({ ...b, finish })),
    resetBody: () => body(resetBody),
    useProfile: (p) => { edit(() => ({ body: p })); set({ comparingBody: false }); },

    begin: () => { if (!get().gesture) set({ gesture: docOf(get()) }); },
    commit() {
      const { gesture, past } = get();
      if (!gesture) return;
      lastKey = "";
      set({ gesture: null, ...(sameDoc(gesture, docOf(get())) ? {} : { past: [...past, gesture].slice(-HISTORY) }) });
    },
    cancel() { const g = get().gesture; if (g) set({ ...g, gesture: null, dirty: fingerprint(g) !== get().baseline }); },
    amend: (o) => set((s) => { const d = { ...docOf(s), outfit: o }; return { outfit: o, ...(s.dirty ? {} : { baseline: fingerprint(d) }) }; }),
    undo: () => travel("past", "future"),
    redo: () => travel("future", "past"),

    load(look, source) {
      get().commit();
      const byId = garments(), saved = isSaved(look) ? look : null;
      const mine = saved !== null && useLibrary.getState().looks.some((l) => l.id === look.id);
      const starter = !!builtInLook(look.id);
      const clean: Outfit = {
        id: mine || starter ? look.id : newId("look"), number: look.number, name: look.name, ...(look.note ? { note: look.note } : {}),
        items: look.items.map((i) => normalizeItem(i, byId[i.garmentId])), pose: look.pose, appearance: look.appearance, tags: look.tags, occasions: look.occasions,
        createdAt: look.createdAt, updatedAt: look.updatedAt,
      };
      edit(() => ({ outfit: clean, scene: saved?.scene ?? null, lighting: saved?.lighting ?? DEFAULT_LIGHTING, camera: saved?.camera ?? DEFAULT_CAMERA }));
      const doc = docOf(get());
      set({
        ...(look.view ? { view: look.view } : {}), lookId: mine ? look.id : null, selected: null, baseline: fingerprint(doc), dirty: false,
        source: source ?? saved?.source ?? (starter ? { kind: "starter", id: look.id } : null),
      });
    },
    save({ name, asNew = false, thumb } = {}) {
      get().commit();
      const s = get(), lib = useLibrary.getState(), now = nowIso();
      const old = asNew || !s.lookId ? undefined : lib.looks.find((l) => l.id === s.lookId);
      const changed = !old && fingerprint(docOf(s)) !== s.baseline;
      const base: Outfit = {
        ...s.outfit, id: old?.id ?? newId("look"), number: old?.number ?? nextLookNumber(lib.looks), name: name?.trim() || s.outfit.name,
        createdAt: old?.createdAt ?? now, updatedAt: now,
      };
      const source: LookSource | undefined = old?.source ?? (s.source?.kind === "starter" && changed ? { kind: "remix", id: s.source.id } : s.source ?? undefined);
      const look: SavedLook = {
        ...base, scene: s.scene, lighting: s.lighting, camera: s.camera, bodyProfileId: s.body.id, favorite: old?.favorite ?? false,
        ...(thumb ?? old?.thumb ? { thumb: thumb ?? old?.thumb } : {}), ...(source ? { source } : {}),
      };
      lib.putLook(look);
      if (thumb && old?.thumb) void releaseBlob(old.thumb);
      const doc = { ...docOf(s), outfit: base };
      set({ outfit: base, lookId: look.id, source: source ?? null, baseline: fingerprint(doc), dirty: false });
      return look;
    },
    saveVersion(label) {
      const { outfit: o, versions } = get();
      const v: OutfitVersion = { id: newId("ver"), outfitId: o.id, label: label.trim() || `Version ${versions.filter((x) => x.outfitId === o.id).length + 1}`, outfit: o, createdAt: nowIso() };
      const mine = versions.filter((x) => x.outfitId === o.id).slice(-(VERSIONS_PER_LOOK - 1));
      set({ versions: [...versions.filter((x) => x.outfitId !== o.id), ...mine, v].slice(-VERSIONS) });
      return v;
    },
    restoreVersion(id) {
      const v = get().versions.find((x) => x.id === id);
      if (v) outfit((o) => ({ ...v.outfit, id: o.id, number: o.number, createdAt: o.createdAt }));
    },
    removeVersion: (id) => set((s) => ({ versions: s.versions.filter((v) => v.id !== id) })),
  };
});

/** The body to draw: the earlier one while it is compared. */
export const useShownBody = (): BodyProfile => useStudio((s) => (s.comparingBody && s.bodyBefore?.id === s.body.id ? s.bodyBefore : s.body));

const dataSchema = z.object({
  outfit: outfitSchema, body: bodyProfileSchema.catch(DEFAULT_PROFILE), scene: sceneSchema.nullable().catch(null), lighting: lightingSchema.catch(DEFAULT_LIGHTING),
  camera: cameraSchema.catch(DEFAULT_CAMERA), lookId: z.string().nullable().catch(null), source: z.unknown().optional(), baseline: z.string().catch(""), versions: z.array(z.unknown()).catch([]),
});
export const studioPersistence = persistStore<StudioState, StudioData>(useStudio, {
  // 2: an older tab would replace a body whose shape it does not know with the default.
  key: "studio", version: 2, delay: 250,
  pick: (s) => ({ ...docOf(s), lookId: s.lookId, source: s.source, baseline: s.baseline, versions: s.versions }),
  parse(raw) {
    const r = dataSchema.safeParse(raw);
    if (!r.success) return null;
    const source = sourceSchema.safeParse(r.data.source);
    const versions = r.data.versions.flatMap((v) => { const p = versionSchema.safeParse(v); return p.success ? [p.data] : []; });
    return { data: { ...r.data, source: source.success ? source.data : null, versions }, dropped: r.data.versions.length - versions.length };
  },
  restore: (d) => ({ ...d, dirty: fingerprint(d) !== d.baseline }),
});
