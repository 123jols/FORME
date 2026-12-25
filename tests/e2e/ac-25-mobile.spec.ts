import { expect, test, type Page } from "@playwright/test";
import { drawn, figure, openStudio, saveLook, savedLooks, settled, stage, wardrobeOpen, wearables, yaw } from "./helpers";

type P = { x: number; y: number };
/** Real touch input through the browser, not synthetic events. */
async function touch(page: Page, paths: { from: P; to: P }[], steps = 14, hold = 0) {
  const cdp = await page.context().newCDPSession(page);
  const at = (t: number) => paths.map(({ from, to }, id) => ({ id, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(0) });
  if (hold) await page.waitForTimeout(hold);
  for (let i = 1; i <= steps; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(i / steps) }); await page.waitForTimeout(12); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
}

test("AC25 a finger turns the mannequin, two fingers zoom, a double tap restores", async ({ page }) => {
  await openStudio(page);
  await settled(stage(page));
  const start = await yaw(page), size = (await figure(page)).height;
  expect(size / 844, "share of the phone's height").toBeGreaterThan(0.5);
  await touch(page, [{ from: { x: 260, y: 350 }, to: { x: 110, y: 350 } }]);
  await settled(stage(page));
  expect(Math.abs((await yaw(page)) - start)).toBeGreaterThan(25);
  expect(await page.evaluate(() => [scrollX, scrollY]), "the page itself does not move").toEqual([0, 0]);

  await touch(page, [{ from: { x: 170, y: 330 }, to: { x: 90, y: 230 } }, { from: { x: 220, y: 370 }, to: { x: 300, y: 470 } }]);
  await settled(stage(page));
  expect((await figure(page)).height, "pinch out enlarges").toBeGreaterThan(size * 1.2);
  await page.touchscreen.tap(195, 350);
  await page.touchscreen.tap(195, 350);
  await settled(stage(page));
  expect(Math.abs((await figure(page)).height - size)).toBeLessThan(size * 0.05);
});

test("AC25 the wardrobe works by touch: open, swipe, try, wear, save, reopen", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  const tops = await wearables(page, "top", 3);
  await page.getByTestId("slot-top").tap();
  await wardrobeOpen(page);
  await settled(stage(page));
  const panel = page.getByTestId("edit-panel"), first = await panel.getAttribute("aria-label");
  await touch(page, [{ from: { x: 190, y: 360 }, to: { x: 40, y: 360 } }]);
  await expect.poll(() => panel.getAttribute("aria-label"), "a swipe moves along the rail").not.toBe(first);

  await page.getByRole("button", { name: "Fit", exact: true }).tap();
  const next = tops.find((g) => !before.includes(g.id))!;
  await page.getByTestId(`garment-${next.id}`).tap();
  await page.getByTestId("wardrobe-wear").tap();
  await expect.poll(() => drawn(page)).toContain(next.id);
  const body = await figure(page), foot = (await page.getByTestId("wardrobe-wear").boundingBox())!;
  expect(body.y, "head clear of the bar").toBeGreaterThanOrEqual(0);
  expect(body.y + body.height, "shoes clear of the panel").toBeLessThanOrEqual(foot.y);

  await page.getByRole("button", { name: "Back to studio" }).tap();
  await saveLook(page);
  await page.reload();
  await page.goto("/lookbook");
  await savedLooks(page).first().tap();
  await expect.poll(() => drawn(page), { timeout: 60_000 }).toContain(next.id);
});

test("AC25 long press and drag from the strip puts a piece on by touch", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  const next = (await wearables(page, "top", 2)).find((g) => !before.includes(g.id))!;
  await page.getByTestId("slot-top").tap();
  await page.getByRole("button", { name: "Fit", exact: true }).tap();
  const piece = page.getByTestId(`garment-${next.id}`);
  await piece.scrollIntoViewIfNeeded();
  const b = (await piece.boundingBox())!, body = await figure(page);
  await touch(page, [{ from: { x: b.x + b.width / 2, y: b.y + b.height / 2 }, to: { x: body.x + body.width / 2, y: body.y + body.height * 0.4 } }], 24, 450);
  await expect.poll(() => drawn(page)).toContain(next.id);
  await expect(page.getByTestId("undo")).toBeEnabled();
});
