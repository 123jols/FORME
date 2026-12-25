import { expect, test } from "@playwright/test";
import { changed, openStudio, settled } from "./helpers";

test("journey 6: two outfits turn together and the preferred one is saved", async ({ page }) => {
  await openStudio(page);
  await page.getByTestId("open-compare").click();
  const a = page.getByTestId("compare-a");
  const b = page.getByTestId("compare-b");
  await expect(a).toBeVisible();
  await expect(b).toBeVisible();
  const [a0, b0] = [await settled(a), await settled(b)];
  expect(await changed(a0, b0), "the two outfits differ").toBeGreaterThan(0.02);

  const box = (await a.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2, { steps: 15 });
  await page.mouse.up();
  const [a1, b1] = [await settled(a), await settled(b)];
  expect(await changed(a0, a1), "dragged side turned").toBeGreaterThan(0.02);
  expect(await changed(b0, b1), "other side turned with it").toBeGreaterThan(0.02);

  await page.goto("/lookbook");
  const before = await page.locator('[data-testid^="saved-outfit-"]').count();
  await openStudio(page);
  await page.getByTestId("open-compare").click();
  await page.getByTestId("compare-keep-b").click();
  await expect(page.getByTestId("toast")).toBeVisible();
  await page.goto("/lookbook");
  await expect(page.locator('[data-testid^="saved-outfit-"]')).toHaveCount(before + 1);
});
