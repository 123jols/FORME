"use client";
/** Call hydrateAll() once from a client provider. Render saved data only once useHydrated() is true. */
import type { BodyProfile } from "@/contracts";
import { normalizeItem } from "@/lib/outfit";
import { photoGarments } from "@/lib/photo-garment";
import { clearBlobs } from "./blobs";
import { fitPictureKeys, fitPicturesPersistence } from "./fit-pictures";
import { useGarmentStore } from "./garments";
import { libraryPersistence, sweepBlobs, useLibrary } from "./library";
import { clearState, flushAll } from "./persist";
import { prefsPersistence, usePrefs } from "./prefs";
import { jobBlobKeys, linkWishes, shopPersistence } from "./shop";
import { studioPersistence, useStudio } from "./studio";
import { allThings, rackPersistence, useRackStore } from "./rack";
import { useWardrobe, wardrobePersistence } from "./wardrobe";

let started: Promise<void> | null = null;
export const hydrateAll = (): Promise<void> => (started ??= (async () => {
  void useGarmentStore.getState().load();
  linkPhotos();
  await Promise.all([prefsPersistence.hydrate(), libraryPersistence.hydrate(), studioPersistence.hydrate(), wardrobePersistence.hydrate(), shopPersistence.hydrate(), fitPicturesPersistence.hydrate(), rackPersistence.hydrate()]);
  linkWishes();
  linkBody();
  linkGarments();
  void sweepBlobs([...jobBlobKeys(), ...fitPictureKeys()]).catch(() => {});
})());

export function useHydrated(): boolean {
  const a = useStudio((s) => s.hydrated), b = useLibrary((s) => s.hydrated), c = usePrefs((s) => s.hydrated);
  const d = useWardrobe((s) => s.hydrated), e = useRackStore((s) => s.hydrated);
  return a && b && c && d && e;
}

/**
 * The studio holds the body on screen; the library holds the saved profiles. Edits flow to the library when a drag ends,
 * and a profile that changed elsewhere (switching, sync, another tab) flows back. The newer updatedAt wins, so it cannot loop.
 */
function linkBody(): void {
  const toLibrary = (b: BodyProfile) => {
    const lib = useLibrary.getState(), saved = lib.profiles.find((p) => p.id === b.id);
    const put = !saved || b.updatedAt > saved.updatedAt;
    if (!put && lib.activeProfileId === b.id) return;
    // One update for both, or the old active profile would flow back in between.
    const row = saved ? { ...b, name: saved.name } : b;
    const profiles = !put ? lib.profiles : saved ? lib.profiles.map((p) => (p.id === b.id ? row : p)) : [...lib.profiles, row];
    useLibrary.setState({ profiles, activeProfileId: b.id });
  };
  const fromLibrary = () => {
    const lib = useLibrary.getState(), s = useStudio.getState(), active = lib.profiles.find((p) => p.id === lib.activeProfileId);
    if (!active || s.gesture) return;
    if (active.id !== s.body.id) s.useProfile(active);
    else if (active.updatedAt > s.body.updatedAt || active.name !== s.body.name) useStudio.setState({ body: active });
  };
  const s = useStudio.getState();
  if (useLibrary.getState().profiles.some((p) => p.id === s.body.id)) toLibrary(s.body); else fromLibrary();
  useStudio.subscribe((now, before) => { if (!now.gesture && (now.body !== before.body || before.gesture)) toLibrary(now.body); });
  useLibrary.subscribe((now, before) => { if (now.profiles !== before.profiles || now.activeProfileId !== before.activeProfileId) fromLibrary(); });
}

/** The manifest can arrive after the outfit: bring colours, fits and controls in line with it, without an undo step. */
function linkGarments(): void {
  const fix = () => {
    const { byId, status } = useGarmentStore.getState(), { outfit } = useStudio.getState();
    if (status !== "ready") return;
    const items = outfit.items.map((i) => normalizeItem(i, byId[i.garmentId]));
    if (items.some((i, n) => i !== outfit.items[n])) useStudio.getState().amend({ ...outfit, items });
  };
  fix();
  useGarmentStore.subscribe((now, before) => { if (now.byId !== before.byId) fix(); });
}
/** Every thing with a photo of its own is a garment of its own. */
function linkPhotos(): void {
  const fix = () => { const g = useGarmentStore.getState(); g.setPhoto(photoGarments(allThings(), g.photo)); };
  fix();
  useLibrary.subscribe((now, before) => { if (now.closet !== before.closet) fix(); });
  useRackStore.subscribe((now, before) => { if (now.tries !== before.tries) fix(); });
}

/** Erase every trace of this person from this browser. Reload afterwards. */
export async function eraseLocalData(): Promise<void> {
  await flushAll();
  await Promise.all([clearState(), clearBlobs()]);
}
export { modelOf, bodyValue, isSet, measuresFor, rangeOf } from "@/lib/body";
export { useStudio, useShownBody, type StudioState } from "./studio";
export { useRotation, useRotationLooks, rotationLooks, rotationProgress, type RotationState } from "./rotation";
export { useLens, useStageLight, type LensState } from "./lens";
export { useRackStore, isWorn, rackPieces, useRackPieces, useRackWorn, useCanUndo, allThings, type RackState, type RackDrag } from "./rack";
export { rackCategoryOf } from "@/lib/rack";
export { useStageItems } from "./stage-items";
export { useWardrobe, useRack, currentRack, railFor, categoryOf, isWardrobeCategory, type WardrobeState } from "./wardrobe";
export { useClosetSpace, useArrangement, currentArrangement, useLayout, useWearing, useLaundryDue, type ClosetSpaceState, type DropResult, type NewClosetItem } from "./closet-space";
export { useFitPictures, useFitPicture, type FitPicturesState } from "./fit-pictures";
export { isSample } from "@/lib/owned";
export { isWearable, shapeOf, isPhotoGarment } from "@/lib/photo-garment";
export { useShop, usePrint, useStageCloth, stageCloth, useWishlist, usePriceDue, type StageCloth, type ShopState, type LinkResult } from "./shop";
export { onboardingAt } from "@/lib/onboarding";
export { useLibrary, findLook, libraryIsEmpty, nextLookNumber, pickLibrary } from "./library";
export { usePrefs, useReducedMotionPref } from "./prefs";
export { useGarments, getGarments, wearable } from "./garments";
export { putBlob, readBlob, loadBlob, deleteBlob, useBlobUrl } from "./blobs";
export { usePersistStatus, flushAll } from "./persist";
