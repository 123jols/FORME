import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import type { GarmentDef, GarmentManifest, MeasurementKey, Slot, WardrobeCategory } from "@/contracts";
import type { StageControls, StageMeasure } from "@/three/types";

declare global {
  interface Window { __forme?: { stage: StageControls; measure(): StageMeasure } }
}

export const stage = (page: Page) => page.getByTestId("stage");
/** The wardrobe's region. Everything in it is fixed, so the region itself has no size and is never "visible": count it. */
export const wardrobe = (page: Page) => page.getByRole("region", { name: "Wardrobe" });
export const wardrobeOpen = (page: Page, why?: string, timeout = 15_000) => expect(wardrobe(page), why).toHaveCount(1, { timeout });
export const wardrobeClosed = (page: Page, why?: string) => expect(wardrobe(page), why).toHaveCount(0);

export async function openStudio(page: Page, path = "/") {
  await page.goto(path);
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
}

/** Mesh numbers read from deformed vertices, not from the controls. */
export const measure = (page: Page) =>
  page.evaluate(() => {
    if (!window.__forme) throw new Error("window.__forme is missing");
    return window.__forme.measure();
  });

/** Garments drawn on the mannequin right now, previews included. */
export const drawn = (page: Page) =>
  page.evaluate(async () => {
    if (!window.__forme) throw new Error("window.__forme is missing");
    await window.__forme.stage.ready();
    return Object.keys(window.__forme.stage.screenBounds()).filter((k) => k !== "mannequin").sort();
  });
export const figure = (page: Page) =>
  page.evaluate(() => {
    if (!window.__forme) throw new Error("window.__forme is missing");
    return window.__forme.stage.screenBounds().mannequin;
  });
/** Turn of the mannequin in degrees. */
export const yaw = async (page: Page) => (Number(await stage(page).getAttribute("data-yaw")) * 180) / Math.PI;

export async function manifest(page: Page): Promise<GarmentDef[]> {
  const r = await page.request.get("/assets/garments/manifest.json");
  expect(r.ok(), "garment manifest").toBe(true);
  return ((await r.json()) as GarmentManifest).garments;
}
/** Everything a person can wear in a slot. Fails when there are too few to choose from. */
export async function wearables(page: Page, slot: Slot, atLeast = 1) {
  const all = (await manifest(page)).filter((g) => g.slot === slot && g.glb);
  expect(all.length, `wearable pieces in ${slot}`).toBeGreaterThanOrEqual(atLeast);
  return all;
}

export const shot = (target: Locator) => target.screenshot({ animations: "disabled" });

/** Share of pixels, 0..1, that differ by more than a visible amount. */
export async function changed(a: Buffer, b: Buffer) {
  const raw = (x: Buffer) => sharp(x).resize(480, 480, { fit: "fill" }).removeAlpha().raw().toBuffer();
  const [p, q] = await Promise.all([raw(a), raw(b)]);
  let n = 0;
  for (let i = 0; i < p.length; i += 3) {
    const d = Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]);
    if (d > 36) n++;
  }
  return n / (p.length / 3);
}

/** Waits until two consecutive frames match, so that easing has ended. */
export async function settled(target: Locator) {
  let last = await shot(target);
  for (let i = 0; i < 20; i++) {
    await target.page().waitForTimeout(250);
    const next = await shot(target);
    if ((await changed(last, next)) < 0.001) return next;
    last = next;
  }
  throw new Error("the stage never came to rest within 5 s");
}

/** Mouse drag in steps, so that thresholds and velocity behave as they do for a person. */
export async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }, steps = 14) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps });
  await page.mouse.up();
}
export const middle = (b: { x: number; y: number; width: number; height: number }) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

/** Opens the wardrobe from the studio's own controls. */
export async function openWardrobe(page: Page, category: WardrobeCategory) {
  // A phone has the categories in the studio. On a desktop they appear once the rail is open, and Swap on a worn piece opens it.
  const slot = page.getByTestId(`slot-${category}`);
  if (!(await slot.isVisible())) {
    await page.locator('[data-testid^="piece-"]').first().click();
    await page.getByRole("button", { name: "Swap" }).click();
  }
  await slot.click();
  await wardrobeOpen(page);
  await expect(page).toHaveURL(new RegExp(`wardrobe=${category}`));
}

/** The name of the piece in focus. */
export const focused = async (page: Page) => (await page.getByTestId("edit-panel").getAttribute("aria-label")) ?? "";

/** Brings a piece into focus the way a person would: its button in a list, or the arrow keys along the rail. */
export async function focusPiece(page: Page, g: GarmentDef) {
  const button = page.getByTestId(`garment-${g.id}`);
  if (await button.isVisible()) await button.click();
  else {
    await wardrobe(page).focus();
    await page.keyboard.press("Home");
    for (let i = 0; i < 60 && (await focused(page)) !== g.name; i++) await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByTestId("edit-panel")).toHaveAttribute("aria-label", g.name);
}

/** Where a piece can be picked up: its button in a list, or its place on the 3D rail. */
export async function railPoint(page: Page, id: string) {
  const box = await page.getByTestId(`garment-${id}`).boundingBox().catch(() => null);
  if (box) return middle(box);
  const b = await page.evaluate((key) => {
    const s = window.__forme?.stage as (StageControls & { railBounds?(): Record<string, DOMRectInit> }) | undefined;
    return s?.railBounds?.()[key] ?? null;
  }, id);
  if (!b) throw new Error(`${id} is neither in a list nor in stage.railBounds()`);
  return middle(b as { x: number; y: number; width: number; height: number });
}
export async function dragToWear(page: Page, id: string) {
  const from = await railPoint(page, id), body = await figure(page);
  await drag(page, from, { x: body.x + body.width / 2, y: body.y + body.height * 0.4 }, 30);
}

/** Opens a slot, focuses a piece and wears it. */
export async function wearPiece(page: Page, category: WardrobeCategory, g: GarmentDef) {
  await openWardrobe(page, category);
  await focusPiece(page, g);
  const wear = page.getByTestId("wardrobe-wear");
  if (await wear.isEnabled()) await wear.click();
  await expect(wear).toBeDisabled();
}
export async function closeWardrobe(page: Page) {
  await page.getByRole("button", { name: "Back to studio" }).click();
  await wardrobeClosed(page);
}
export async function saveLook(page: Page) {
  await page.getByTestId("save-outfit").click();
  await expect(page.getByTestId("toast")).toContainText(/lookbook|saved/i);
  await expect(page.getByTestId("toast"), "a saved look keeps its picture").not.toContainText("without a picture");
}
export const savedLooks = (page: Page) => page.locator('[data-testid^="saved-outfit-"]');

/** Moves a role=slider with the keyboard until it reaches the value. */
export async function setMeasure(page: Page, key: MeasurementKey, value: number) {
  const slider = page.getByTestId(`measure-${key}`);
  await slider.focus();
  const read = async () => Number(await slider.getAttribute("aria-valuenow"));
  for (let i = 0; i < 400; i++) {
    const now = await read();
    if (Math.abs(now - value) < 0.5) return;
    await slider.press(now < value ? "ArrowRight" : "ArrowLeft");
    if ((await read()) === now) throw new Error(`measure-${key} stopped at ${now}, wanted ${value}`);
  }
  throw new Error(`measure-${key} did not reach ${value}`);
}

/** Console errors and uncaught exceptions, collected from the moment it is called. */
export function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${m.text()} ${m.location().url}`); });
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

/** Decodes a poster and checks its size, a figure in the middle and pieces around it. */
export async function checkPoster(file: string, width: number, height: number) {
  const meta = await sharp(file).metadata();
  expect([meta.width, meta.height]).toEqual([width, height]);
  const spread = async (x: number, y: number, w: number, h: number) => {
    // Extract to a buffer first: stats() reads the source image, not the pipeline.
    const part = await sharp(file).extract({ left: Math.round(x * width), top: Math.round(y * height), width: Math.round(w * width), height: Math.round(h * height) }).png().toBuffer();
    return Math.max(...(await sharp(part).stats()).channels.slice(0, 3).map((c) => c.stdev));
  };
  expect(await spread(0.32, 0.2, 0.36, 0.6), "mannequin in the centre").toBeGreaterThan(12);
  const sides = await Promise.all([[0.02, 0.1], [0.02, 0.52], [0.7, 0.1], [0.7, 0.52]].map(([x, y]) => spread(x, y, 0.28, 0.36)));
  expect(sides.filter((s) => s > 5).length, "areas beside the mannequin that hold pieces").toBeGreaterThanOrEqual(3);
}
