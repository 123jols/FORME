import { expect, test } from "@playwright/test";
import { changed, closeWardrobe, dragToWear, drawn, figure, focused, focusPiece, measure, openStudio, openWardrobe, railPoint, settled, stage, wardrobeOpen, wardrobeClosed, wearables, wearPiece } from "./helpers";

test("AC6 tapping the worn shirt or its category opens the rack, and Back closes it", async ({ page }) => {
  await openStudio(page);
  const tee = await page.evaluate(() => window.__forme!.stage.screenBounds()["tee-heavyweight"]);
  // The jacket is open, so the tee shows in the middle of the chest.
  await stage(page).click({ position: { x: tee.x + tee.width / 2, y: tee.y + tee.height * 0.45 } });
  await wardrobeOpen(page);
  await expect(page).toHaveURL(/wardrobe=(top|outerwear)/);
  await page.goBack();
  await wardrobeClosed(page);
  await openWardrobe(page, "top");
  await page.reload();
  await wardrobeOpen(page, "a refresh keeps the wardrobe open", 30_000);
});

test("AC7 hanging garments can be browsed", async ({ page }) => {
  await openStudio(page);
  const tops = await wearables(page, "top", 4);
  await openWardrobe(page, "top");
  await expect(page.getByLabel("Display"), "tops hang on the rack by default").toHaveValue("rack");
  const seen = new Set([await focused(page)]);
  const first = await settled(stage(page));
  for (let i = 1; i < Math.min(tops.length, 6); i++) {
    await page.getByRole("button", { name: "Next piece" }).click();
    seen.add(await focused(page));
  }
  expect(seen.size).toBe(Math.min(tops.length, 6));
  expect(await changed(first, await settled(stage(page))), "the rail moved").toBeGreaterThan(0.01);
});

test("AC8 a garment can be inspected from several angles", async ({ page }) => {
  await openStudio(page);
  const [top] = await wearables(page, "top");
  await openWardrobe(page, "top");
  await focusPiece(page, top);
  await page.getByRole("button", { name: /inspect/i }).click();
  const view = await settled(stage(page));
  const box = (await stage(page).boundingBox())!, y = box.y + box.height * 0.45;
  const angles = [view];
  for (let i = 0; i < 3; i++) {
    await page.mouse.move(box.x + box.width * 0.3, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.45, y, { steps: 12 });
    await page.mouse.up();
    angles.push(await settled(stage(page)));
  }
  for (let i = 1; i < angles.length; i++) expect(await changed(angles[i - 1], angles[i]), `turn ${i}`).toBeGreaterThan(0.01);
  await page.keyboard.press("Escape");
  await wardrobeOpen(page, "Escape leaves the inspection, not the wardrobe");
});

test("AC9 colour, material and fit of a garment change on the mannequin", async ({ page }) => {
  await openStudio(page);
  const all = [...(await wearables(page, "top")), ...(await wearables(page, "outerwear")), ...(await wearables(page, "bottom"))];
  const g = all.find((x) => x.fabrics.length > 1 && x.fits.length > 1 && x.colors.length > 1);
  if (!g) throw new Error("no wearable garment supports a second material together with fits and colours");
  await openWardrobe(page, g.slot);
  await focusPiece(page, g);
  const plain = await settled(stage(page));
  await page.locator('[data-testid^="color-"][aria-pressed="false"]').first().click();
  const recolored = await settled(stage(page));
  expect(await changed(plain, recolored), "colour").toBeGreaterThan(0.01);

  const width = (await measure(page)).garments[g.id].width;
  const fit = g.fits.find((f) => f !== g.defaultFit && (f === "fitted" || f === "extra")) ?? g.fits.find((f) => f !== g.defaultFit)!;
  await page.getByTestId(`fit-${fit}`).click();
  await settled(stage(page));
  expect(Math.abs((await measure(page)).garments[g.id].width - width), "the fit changes the mesh, in cm").toBeGreaterThan(1);

  await page.getByRole("button", { name: "Details" }).click();
  const cloth = await settled(stage(page));
  await page.getByRole("group", { name: "Fabric" }).getByRole("button", { pressed: false }).first().click();
  expect(await changed(cloth, await settled(stage(page))), "material").toBeGreaterThan(0.002);
});

test("AC10 a garment is dragged from the rail onto the mannequin", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  const next = (await wearables(page, "top", 2)).find((g) => !before.includes(g.id))!;
  await openWardrobe(page, "top");

  // Let go beside the mannequin: nothing is worn.
  const from = await railPoint(page, next.id), body = await figure(page);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(Math.max(4, body.x - 160), body.y + 20, { steps: 20 });
  await page.mouse.up();
  await settled(stage(page));
  await expect(page.getByTestId("undo"), "a missed drop changes nothing").toHaveCount(0);

  await dragToWear(page, next.id);
  await expect.poll(() => drawn(page)).toContain(next.id);
  await expect(page.getByTestId("undo")).toBeEnabled();
  await closeWardrobe(page);
  expect(await drawn(page), "still worn after the wardrobe closes").toContain(next.id);
  await page.getByTestId("undo").click();
  await expect.poll(() => drawn(page), "one undo step").toEqual(before);
});

test("AC11, AC12 and AC13 trousers and shoes are replaced and an accessory is added", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  for (const slot of ["bottom", "shoes"] as const) {
    const pieces = await wearables(page, slot, 2);
    const old = pieces.find((g) => before.includes(g.id))!, next = pieces.find((g) => !before.includes(g.id))!;
    await wearPiece(page, slot, next);
    await closeWardrobe(page);
    const now = await drawn(page);
    expect(now).toContain(next.id);
    expect(now, `${slot} are swapped, not stacked`).not.toContain(old.id);
  }
  const extra = (await wearables(page, "accessory", 2)).find((g) => !before.includes(g.id))!;
  const count = (await drawn(page)).length;
  await wearPiece(page, "accessory", extra);
  await closeWardrobe(page);
  const now = await drawn(page);
  expect(now).toContain(extra.id);
  expect(now.length, "an accessory joins the outfit").toBe(count + 1);
});

test("AC14 holding Compare shows the previous outfit", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  const next = (await wearables(page, "top", 2)).find((g) => !before.includes(g.id))!;
  await openWardrobe(page, "top");
  await focusPiece(page, next);
  await expect.poll(() => drawn(page), "the piece in focus is previewed").toContain(next.id);
  const previewed = await settled(stage(page));
  const compare = page.getByRole("button", { name: "Hold to compare" });
  await compare.hover();
  await page.mouse.down();
  await expect.poll(() => drawn(page)).toEqual(before);
  expect(await changed(previewed, await settled(stage(page)))).toBeGreaterThan(0.01);
  await page.mouse.up();
  await expect.poll(() => drawn(page)).toContain(next.id);
  await page.getByRole("button", { name: "Keep original" }).click();
  await expect.poll(() => drawn(page)).toEqual(before);
});
