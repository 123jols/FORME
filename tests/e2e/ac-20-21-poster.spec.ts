import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { checkPoster, drawn, openStudio } from "./helpers";

async function openBreakdown(page: Page) {
  await openStudio(page);
  const worn = await drawn(page);
  await page.getByTestId("open-breakdown").click();
  await expect(page.getByTestId("breakdown-stage")).toBeVisible({ timeout: 60_000 });
  return worn;
}
async function exported(page: Page, name: string) {
  const waiting = page.waitForEvent("download", { timeout: 90_000 });
  await page.getByTestId("export-poster").click();
  const file = join(process.cwd(), "screens", name);
  await (await waiting).saveAs(file);
  return file;
}

test("AC20 the breakdown shows every worn piece and lets them be moved and named", async ({ page }) => {
  const worn = await openBreakdown(page);
  const items = page.locator('[data-testid^="breakdown-item-"]');
  await expect(items).toHaveCount(worn.length);
  // Automatic layout: no two pieces may cover each other.
  const boxes = await items.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as { x: number; y: number; width: number; height: number }));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x), h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    expect(w > 2 && h > 2, `pieces ${i} and ${j} overlap`).toBe(false);
  }
  const from = (await items.first().boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + from.height / 2 + 60, { steps: 10 });
  await page.mouse.up();
  expect((await items.first().boundingBox())!.y - from.y, "the piece follows the pointer").toBeGreaterThan(30);
  await expect(page.getByLabel("Name", { exact: true })).not.toHaveValue("");
  for (const style of ["Japanese", "Dark", "Blueprint", "Front and back"]) {
    await page.getByRole("button", { name: new RegExp(style, "i") }).or(page.getByRole("radio", { name: new RegExp(style, "i") })).first().click();
    await expect(page.getByTestId("breakdown-stage")).toBeVisible();
    await expect(items.first()).toBeVisible({ timeout: 40_000 });
  }
});

test("AC21 exported pictures have the exact size and content, whatever the window", async ({ page }) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openBreakdown(page);
  await checkPoster(await exported(page, "export-poster-1080x1920.png"), 1080, 1920);
  const pick = (name: RegExp) => page.getByRole("button", { name }).or(page.getByRole("radio", { name })).first().click();
  for (const [name, w, h] of [[/1080\s*[×x]\s*1350|portrait/i, 1080, 1350], [/1080\s*[×x]\s*1080|square/i, 1080, 1080], [/2160\s*[×x]\s*3840|4k/i, 2160, 3840]] as const) {
    await pick(name);
    await checkPoster(await exported(page, `export-poster-${w}x${h}.png`), w, h);
  }
  // A 4K export must be drawn at that size, not enlarged: fine detail disappears when it is halved and doubled again.
  const big = sharp(join(process.cwd(), "screens", "export-poster-2160x3840.png")).removeAlpha().greyscale();
  const full = await big.clone().raw().toBuffer();
  const soft = await sharp(await big.clone().resize(1080, 1920).png().toBuffer()).resize(2160, 3840).greyscale().raw().toBuffer();
  let lost = 0;
  for (let i = 0; i < full.length; i++) if (Math.abs(full[i] - soft[i]) > 12) lost++;
  expect(lost / full.length, "share of pixels with detail only 4K can hold").toBeGreaterThan(0.002);
});
