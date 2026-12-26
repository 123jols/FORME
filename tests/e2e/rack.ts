/** The rack as a person uses it: pictures go in through the file field, clothes are pressed where they are drawn. */
import { mkdirSync } from "node:fs";
import { expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { changed, drawn, figure, openStudio } from "./helpers";

export const OUT = process.env.RACK_SHOTS ?? "screens/rack-check";
export const SHIRT = process.env.RACK_SHIRT ?? "tests/fixtures/clothing/04.jpg", JEANS = process.env.RACK_JEANS ?? "tests/fixtures/clothing/jeans-flat.png";
mkdirSync(OUT, { recursive: true });

export async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openStudio(page, "/wardrobe");
  return errors;
}
export const press = async (page: Page, x: number, y: number) => { if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };

/** Only the mannequin: rack, words and messages are outside the cut. */
export async function person(page: Page, name?: string) {
  await expect.poll(async () => { const a = await cut(page); await page.waitForTimeout(350); return changed(a, await cut(page)); }, { timeout: 25_000, message: "the mannequin comes to rest" }).toBeLessThan(0.002);
  const b = await cut(page);
  if (name) await page.screenshot({ path: `${OUT}/${name}.png` });
  return b;
}
/** One frame for the whole test: bounds follow the clothes, and a frame that moves would look like a change. */
const frames = new WeakMap<Page, { x: number; y: number; width: number; height: number }>();
async function cut(page: Page) {
  const f = frames.get(page) ?? await figure(page); frames.set(page, f);
  const v = page.viewportSize()!, x = Math.max(0, f.x), y = Math.max(0, f.y);
  return page.screenshot({ clip: { x, y, width: Math.min(v.width - x, f.width), height: Math.min(v.height - y, f.height) }, animations: "disabled" });
}
/** Difference above the waist and from the thigh down, 0..1. Between them a hem may hang. */
export async function parts(a: Buffer, b: Buffer) {
  const half = async (i: Buffer, low: boolean) => { const { width, height } = await sharp(i).metadata(), cut = Math.round(height! * 0.6); return sharp(i).extract({ left: 0, top: low ? cut : 0, width: width!, height: low ? height! - cut : Math.round(height! * 0.45) }).png().toBuffer(); };
  return { upper: await changed(await half(a, false), await half(b, false)), lower: await changed(await half(a, true), await half(b, true)) };
}
export const pieces = (page: Page) => page.locator("[data-testid^=rack-piece-]");
/** Adds a picture with "+ Add Clothes" and waits until it hangs there with its own shape. Answers its id. */
export async function upload(page: Page, file: string) {
  const had = await pieces(page).evaluateAll((l) => l.map((b) => b.dataset.testid));
  await page.getByTestId("rack-add").click(); await page.getByTestId("add-file").setInputFiles(file);
  let id = "";
  await expect.poll(async () => { id = (await pieces(page).evaluateAll((l) => l.map((b) => b.dataset.testid))).find((x) => !had.includes(x))?.replace("rack-piece-", "") ?? ""; return id; }, { timeout: 60_000, message: "the picture is on the rack" }).not.toBe("");
  await expect(page.getByTestId("wear-preparing")).toHaveCount(0, { timeout: 60_000 }); await page.waitForTimeout(1500);
  return id;
}
/** Presses a piece where it is drawn. */
export async function tapPiece(page: Page, id: string) {
  const b = (await page.getByTestId(`rack-piece-${id}`).boundingBox())!;
  await press(page, b.x + b.width / 2, b.y + b.height / 2);
}
export async function category(page: Page, id: string) { await page.getByTestId("rack-category").click(); await page.getByTestId(`rack-category-${id}`).click(); await expect(page.getByTestId("rack-category")).toHaveAttribute("data-category", id); await page.waitForTimeout(900); }
export { changed, drawn };
