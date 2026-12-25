import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { changed, checkPoster, closeWardrobe, drag, dragToWear, drawn, focused, focusPiece, measure, openStudio, savedLooks, saveLook, settled, stage, wardrobeOpen, wearables, yaw } from "./helpers";

/** SPEC_WARDROBE section 18, in order, in one sitting. The phone runs the same path in ac-25-mobile. */
test("the wardrobe in twenty steps", async ({ page }) => {
  test.setTimeout(360_000);
  await test.step("1 open the fitting studio", () => openStudio(page));
  const original = await drawn(page), tops = await wearables(page, "top", 3);
  const pick = tops.find((g) => !original.includes(g.id) && g.colors.length > 1 && g.fits.length > 1)!;
  expect(pick, "a second top with colours and fits").toBeTruthy();

  await test.step("2 and 3 tap the shirt, the rack arrives", async () => {
    const tee = await page.evaluate(() => window.__forme!.stage.screenBounds()["tee-heavyweight"]);
    await stage(page).click({ position: { x: tee.x + tee.width / 2, y: tee.y + tee.height * 0.45 } });
    await wardrobeOpen(page);
    await expect(page).toHaveURL(/wardrobe=top/);
    await settled(stage(page));
  });
  await test.step("4 swipe through several shirts", async () => {
    const seen = new Set([await focused(page)]);
    const b = (await stage(page).boundingBox())!, y = b.y + b.height * 0.4;
    for (let i = 0; i < 6 && seen.size < 3; i++) {
      await drag(page, { x: b.x + b.width * 0.4, y }, { x: b.x + b.width * 0.22, y });
      await settled(stage(page));
      seen.add(await focused(page));
    }
    expect(seen.size, "shirts reached by swiping").toBeGreaterThanOrEqual(3);
  });
  await test.step("5 select a garment", () => focusPiece(page, pick));
  await test.step("6 rotate and inspect it", async () => {
    await page.getByRole("button", { name: /inspect/i }).click();
    const a = await settled(stage(page)), b = (await stage(page).boundingBox())!, y = b.y + b.height * 0.4;
    await drag(page, { x: b.x + b.width * 0.3, y }, { x: b.x + b.width * 0.45, y });
    expect(await changed(a, await settled(stage(page)))).toBeGreaterThan(0.01);
    await page.keyboard.press("Escape");
  });
  let color = "", fit = "";
  await test.step("7 change its colour", async () => {
    const a = await settled(stage(page));
    color = (await page.locator('[data-testid^="color-"][aria-pressed="false"]').first().getAttribute("data-testid"))!;
    await page.getByTestId(color).click();
    expect(await changed(a, await settled(stage(page)))).toBeGreaterThan(0.005);
  });
  await test.step("8 and 9 change its fit and see it on the mannequin", async () => {
    await expect.poll(() => drawn(page)).toContain(pick.id);
    const width = (await measure(page)).garments[pick.id].width;
    fit = `fit-${pick.fits.find((f) => f !== pick.defaultFit)!}`;
    await page.getByTestId(fit).click();
    await settled(stage(page));
    expect(Math.abs((await measure(page)).garments[pick.id].width - width)).toBeGreaterThan(0.5);
  });
  await test.step("10 compare with the original outfit", async () => {
    await page.getByRole("button", { name: "Hold to compare" }).hover();
    await page.mouse.down();
    await expect.poll(() => drawn(page)).toEqual(original);
    await page.mouse.up();
    await expect.poll(() => drawn(page)).toContain(pick.id);
  });
  await test.step("11 and 12 drag it onto the mannequin, which confirms it", async () => {
    await dragToWear(page, pick.id);
    await expect(page.getByTestId("wardrobe-wear")).toBeDisabled();
    await expect(page.getByTestId(color), "the drag keeps the chosen colour").toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId(fit), "and the chosen fit").toHaveAttribute("aria-pressed", "true");
  });
  await test.step("13 and 14 switch to trousers and wear baggy denim", async () => {
    await page.getByTestId("slot-bottom").click();
    const denim = (await wearables(page, "bottom", 2)).filter((g) => /denim|jean/i.test(`${g.id} ${g.type}`));
    const baggy = denim.find((g) => /baggy|loose|wide/i.test(`${g.id} ${g.type} ${g.name}`) && !original.includes(g.id)) ?? denim.find((g) => !original.includes(g.id));
    expect(baggy, "a baggy denim that is not worn yet").toBeTruthy();
    await focusPiece(page, baggy!);
    await page.getByTestId("wardrobe-wear").click();
    await expect.poll(() => drawn(page)).toContain(baggy!.id);
  });
  await test.step("15 change footwear", async () => {
    await page.getByTestId("slot-shoes").click();
    const shoes = (await wearables(page, "shoes", 2)).find((g) => !original.includes(g.id))!;
    await focusPiece(page, shoes);
    await page.getByTestId("wardrobe-wear").click();
    await expect.poll(() => drawn(page)).toContain(shoes.id);
  });
  await closeWardrobe(page);
  const final = await drawn(page);
  await test.step("16 rotate the finished mannequin", async () => {
    const b = (await stage(page).boundingBox())!, from = await yaw(page), y = b.y + b.height * 0.45;
    await drag(page, { x: b.x + b.width * 0.35, y }, { x: b.x + b.width * 0.65, y });
    await settled(stage(page));
    expect(Math.abs((await yaw(page)) - from)).toBeGreaterThan(40);
    await page.getByTestId("view-front").click();
  });
  const picture = await settled(stage(page));
  await test.step("17 save it", () => saveLook(page));
  await test.step("18 refresh and reopen", async () => {
    await page.reload();
    await page.goto("/lookbook");
    await savedLooks(page).first().click();
    await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
    await expect.poll(() => drawn(page), { timeout: 30_000 }).toEqual(final);
    if (new URL(page.url()).pathname === "/") expect(await changed(picture, await settled(stage(page)))).toBeLessThan(0.03);
  });
  await test.step("19 and 20 make the breakdown poster and check the file", async () => {
    await page.goto("/breakdown");
    await expect(page.getByTestId("breakdown-stage")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-testid^="breakdown-item-"]')).toHaveCount(final.length);
    const waiting = page.waitForEvent("download", { timeout: 90_000 });
    await page.getByTestId("export-poster").click();
    const file = join(process.cwd(), "screens", "wardrobe-20-poster.png");
    await (await waiting).saveAs(file);
    await checkPoster(file, 1080, 1920);
  });
});
