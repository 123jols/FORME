"use client";
import { useEffect, useState } from "react";
import type { AppearanceId, BodyKey, BodyModel, FitId, MannequinFinish, OutfitItem, PoseId, SceneId, Slot } from "@/contracts";
import { DEFAULT_MEASUREMENTS, DEFAULT_PROFILE, SHAPES } from "@/data/body";
import { estimate, withMeasurement, withModel, withShape } from "@/lib/body";
import { daylightAt } from "@/lib/daylight";
import { useStageView } from "@/components/shell/stage-view";
import { isWardrobeCategory, useRotation, useWardrobe } from "@/state";
import { photoGarment, photoGarments, PHOTO_SHAPES } from "@/lib/photo-garment";
import { putBlob } from "@/state/blobs";
import { getGarments, useGarmentStore } from "@/state/garments";
import { useLibrary } from "@/state/library";
import { wearableOf } from "@/three/photo/asset";
import { prepareWear } from "@/three/photo/prepare";
import { RUNWAY, runwayPieces } from "@/data/runway";
import { useStageMode } from "@/three/stage/use-mode";
import { DEFAULT_CAMERA, DEFAULT_LIGHTING, VIEW_YAW, type StageControls, type StageOptions } from "@/three/types";
import { Stage } from ".";

declare global { interface Window { stage?: StageControls; setLook?(index: number): void } }

/** A picture from this site, worn: the whole way from photo to garment. Only in this page's own storage. */
async function fromPhoto(url: string, type: string, slot: Slot, fit: FitId): Promise<OutfitItem[]> {
  const image = await putBlob(await (await fetch(url)).blob()), item = useLibrary.getState().addClosetItem({ name: "Lab photo", slot, type, colors: [], fit, season: [], occasions: [], image }), t0 = performance.now(), r = await prepareWear(item);
  if (r.points) { const w = await wearableOf(item, undefined); if ("mask" in w) { const { mask, points, kind } = w; (window as unknown as { photoShape: unknown }).photoShape = { kind, points, width: mask.width, height: mask.height, on: Array.from(mask.data).join("") }; } }
  console.info("photo", JSON.stringify(r), Math.round(performance.now() - t0), "ms");
  if (!r.points) return [];
  PHOTO_SHAPES.ready = true;
  useLibrary.getState().patchClosetItem(item.id, { photoMarks: { front: r.points.at } });
  const { closet } = useLibrary.getState(), def = photoGarment(closet.find((c) => c.id === item.id) ?? item);
  if (!def) return [];
  useGarmentStore.getState().setPhoto(photoGarments(closet));
  return [{ garmentId: def.id, colorId: def.defaultColor, fabric: def.fabric, fit: def.defaultFit, controls: {}, closetItemId: item.id }];
}

/** Developer page: /stage-lab?pose=walk,turn&scene=loft&h=172&kg=63&f=0.2&view=side&wear=none */
export function StageLab() {
  const [options, setOptions] = useState<StageOptions | null>(null);
  useEffect(() => {
    void (async () => {
      const q = new URLSearchParams(location.search), get = (k: string, d: string) => q.get(k) ?? d;
      const { garments, byId } = await getGarments(), copies = +get("clones", "0");
      // Stand-ins, so that a full rail can be judged before all pieces exist.
      if (copies) {
        const more = garments.filter((g) => g.glb).flatMap((g) => Array.from({ length: copies }, (_, n) => ({ ...g, id: `${g.id}--${n}`, defaultColor: g.colors[(n + 1) % g.colors.length].id }))), all = [...garments, ...more];
        useGarmentStore.setState({ garments: all, byId: Object.fromEntries(all.map((g) => [g.id, g])) });
      }
      const wear = get("wear", "all"), own = q.has("photo") ? await fromPhoto(get("photo", ""), get("type", "shirt"), get("slot", "top") as Slot, get("fit", "regular") as FitId) : [];
      const items = garments.filter((g) => g.glb && wear !== "none" && (wear === "all" || wear.split(",").includes(g.id))).map((g): OutfitItem => ({
        garmentId: g.id, colorId: q.get(`c.${g.id}`) ?? g.defaultColor, fabric: g.fabric, fit: g.defaultFit, controls: {},
      })).concat(own);
      const measurements = q.has("h") || q.has("kg") ? estimate(+get("h", "172"), +get("kg", "63"), +get("f", "0.2"), "regular") : DEFAULT_MEASUREMENTS;
      // model=female,male,neutral side by side, shape=pear, set=waist:80;posture:1
      const bodies = (q.has("model") ? (get("model", "").split(",") as BodyModel[]) : []).map((id, i) => {
        const shapes = get("shape", "").split(","), shape = SHAPES[id].find((x) => x.id === (shapes[i] ?? shapes[0]));
        let b = withModel({ ...DEFAULT_PROFILE, model: undefined }, id);
        if (shape) b = withShape(b, shape.id);
        for (const s of get("set", "").split(";").filter(Boolean)) { const [k, v] = s.split(":"); b = withMeasurement(b, k as BodyKey, +v); }
        return b;
      });
      // look=runway-01: exactly as /welcome dresses it.
      const look = RUNWAY.find((l) => l.id === q.get("look"));
      if (look) {
        const b = withModel(DEFAULT_PROFILE, look.model);
        document.title = JSON.stringify(runwayPieces(look, byId).missing);
        setOptions({
          figures: [{ id: "main", items: runwayPieces(look, byId).ready, measurements: b.measurements, model: b.model, finish: b.finish, pose: look.outfit.pose }], appearance: "porcelain", scene: null, lighting: DEFAULT_LIGHTING,
          camera: DEFAULT_CAMERA, insets: { top: 0, right: 0, bottom: 0, left: 0 }, layout: "single", silhouette: false, day: null, split: 0.5, reducedMotion: true,
        });
        return;
      }
      const poses = get("pose", "pocket").split(",") as PoseId[], yaw = VIEW_YAW[get("view", "front") as keyof typeof VIEW_YAW];
      useRotation.setState({ index: +get("at", "0") });
      const rack = q.get("rack"), closet = q.has("closet"), split = Math.round(innerWidth * 0.58);
      if (isWardrobeCategory(rack)) {
        useWardrobe.getState().openAt(rack); useWardrobe.setState({ display: get("display", "rack") as "rack", inspecting: q.has("inspect") });
        if (q.has("mix")) useWardrobe.setState({ rack: "favorites", favorites: get("mix", "").split(","), index: +get("i", "0") });
        useStageView.setState({ clothes: { x: 0, y: 72, width: split, height: innerHeight - 284 } });
      }
      if (closet) { useStageMode.setState({ mode: "closet" }); useStageView.setState({ clothes: { x: 0, y: 72, width: innerWidth, height: innerHeight - 144 } }); }
      setOptions({
        figures: bodies.length ? bodies.map((b, i) => ({ id: `f${i}`, items, measurements: b.measurements, model: b.model, finish: get("finish", "porcelain") as MannequinFinish, pose: poses[i % poses.length], yaw })) : poses.map((pose, i) => ({ id: `f${i}`, items, measurements, finish: get("finish", "porcelain") as MannequinFinish, pose, yaw })),
        appearance: get("appearance", "porcelain") as AppearanceId, scene: q.get("scene") as SceneId | null, lighting: q.has("hour") ? daylightAt(+get("hour", "12")).lighting : DEFAULT_LIGHTING,
        camera: { ...DEFAULT_CAMERA, framing: get("framing", "full") as "full" }, insets: rack ? { top: 72, right: 0, bottom: 116, left: split } : { top: 0, right: 0, bottom: 0, left: 0 },
        layout: q.has("at") ? "lineup" : q.has("split") ? "split" : poses.length > 1 || bodies.length > 1 ? "side" : "single", silhouette: q.has("dark"), day: q.has("hour") ? daylightAt(+get("hour", "12")) : null, split: 0.5, reducedMotion: q.has("still"),
      });
    })();
  }, []);
  return options && (
    <div style={{ position: "fixed", inset: 0 }}>
      <Stage options={options} onReady={(c) => { window.stage = c; window.setLook = (index) => useRotation.setState({ index }); }} onError={(m) => console.error("stage:", m)} />
    </div>
  );
}
