import { expect, test } from "@playwright/test";
import { changed, closeWardrobe, drag, drawn, figure, focusPiece, measure, openStudio, openWardrobe, savedLooks, saveLook, settled, stage, wearables, wearPiece } from "./helpers";

test("AC15 and AC16 an edited look is saved and reopens after a refresh exactly as it was", async ({ page }) => {
  await openStudio(page);
  const jacket = (await wearables(page, "outerwear")).find((g) => g.colors.length > 1 && g.fits.length > 1)!;
  await openWardrobe(page, "outerwear");
  await focusPiece(page, jacket);
  const color = await page.locator('[data-testid^="color-"][aria-pressed="false"]').first().getAttribute("data-testid");
  await page.getByTestId(color!).click();
  const fit = `fit-${jacket.fits.find((f) => f !== jacket.defaultFit)!}`;
  await page.getByTestId(fit).click();
  await page.getByTestId("wardrobe-wear").click();
  await closeWardrobe(page);
  const trousers = await wearables(page, "bottom", 2), worn = await drawn(page);
  await wearPiece(page, "bottom", trousers.find((g) => !worn.includes(g.id))!);
  await closeWardrobe(page);
  const picture = await settled(stage(page)), pieces = await drawn(page), mesh = await measure(page);
  await saveLook(page);

  await page.reload();
  await page.goto("/lookbook");
  await expect(savedLooks(page)).toHaveCount(1);
  await savedLooks(page).first().click();
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  await expect.poll(() => drawn(page), { timeout: 30_000 }).toEqual(pieces);
  expect((await measure(page)).garments[jacket.id].width).toBeCloseTo(mesh.garments[jacket.id].width, 0);
  if (new URL(page.url()).pathname !== "/") await openStudio(page);
  await page.getByTestId("view-front").click();
  expect(await changed(picture, await settled(stage(page)))).toBeLessThan(0.03);
  await openWardrobe(page, "outerwear");
  await focusPiece(page, jacket);
  await expect(page.getByTestId(color!)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId(fit)).toHaveAttribute("aria-pressed", "true");
});

test("AC22 a personal collection keeps the looks put into it", async ({ page }) => {
  await openStudio(page);
  await saveLook(page);
  await page.goto("/lookbook");
  await page.getByTestId("collection-new").click();
  await page.getByRole("dialog").getByLabel("Name").fill("Monday rotation");
  await page.keyboard.press("Enter");
  const collection = page.locator('[data-testid^="collection-"]').filter({ hasText: "Monday rotation" });
  await expect(collection).toBeVisible();
  await page.getByTestId("collection-saved").click();
  await page.getByRole("button", { name: /^More for / }).first().click();
  await page.getByRole("checkbox", { name: "Monday rotation" }).check();
  await page.keyboard.press("Escape");
  await page.reload();
  await collection.click();
  await expect(savedLooks(page), "the look is inside after a refresh").toHaveCount(1);
});

test("AC22 a garment of one's own goes into the closet with its photo and stays there", async ({ page }) => {
  await page.goto("/closet");
  await page.getByTestId("closet-add").click();
  const sharp = (await import("sharp")).default;
  const photo = await sharp({ create: { width: 600, height: 800, channels: 3, background: "#27406b" } }).jpeg().toBuffer();
  await page.getByTestId("closet-file").setInputFiles({ name: "shirt.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByAltText("Your photo")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Navy linen shirt");
  await page.getByTestId("closet-save").click();
  const item = page.locator('[data-testid^="closet-item-"]').filter({ hasText: "Navy linen shirt" });
  await expect(item).toBeVisible();
  await page.reload();
  await expect(item).toBeVisible({ timeout: 20_000 });
  const loaded = await item.locator("img").first().evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth));
  expect(loaded, "the photo itself survived").toBeGreaterThan(100);
});

test("AC23 one piece gives several different outfits that can be worn", async ({ page }) => {
  await openStudio(page);
  const before = await drawn(page);
  const anchor = (await wearables(page, "top")).find((g) => before.includes(g.id))!;
  const sets = new Set<string>();
  let offered = 1;
  for (let i = 0; i < offered; i++) {
    await page.getByTestId(`piece-${anchor.id}`).click();
    await page.getByTestId("piece-ideas").click();
    const ideas = page.getByRole("dialog").getByRole("listitem").filter({ has: page.locator("img") });
    await expect(ideas.first()).toBeVisible();
    offered = await ideas.count();
    expect(offered, "outfits around the tee").toBeGreaterThanOrEqual(3);
    await ideas.nth(i).getByRole("button").click();
    await settled(stage(page));
    const worn = await drawn(page);
    expect(worn, "the chosen piece stays in every outfit").toContain(anchor.id);
    sets.add(worn.join());
    await page.getByTestId("undo").click();
    await expect.poll(() => drawn(page)).toEqual(before);
    await page.reload();
    await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  }
  expect(sets.size, "distinct outfits on the mannequin").toBe(offered);
});

test("AC24 Look Rotation moves between whole dressed mannequins", async ({ page }) => {
  await openStudio(page);
  await page.getByTestId("open-looks").click();
  const line = page.getByTestId("rotation-stage"), look = page.getByTestId("rotation-look");
  await expect(line).toBeVisible();
  const start = await settled(line), number = async () => Number(await look.getAttribute("data-look"));
  const first = await number(), title = await look.innerText();
  const box = (await line.boundingBox())!, y = box.y + box.height / 2;
  await drag(page, { x: box.x + box.width * 0.7, y }, { x: box.x + box.width * 0.35, y });
  await expect.poll(number, "a drag to the left goes on to a later look").toBeGreaterThan(first);
  expect(await look.innerText(), "the information follows").not.toBe(title);
  expect(await changed(start, await settled(line))).toBeGreaterThan(0.02);
  const now = await number();
  await page.getByTestId("rotation-next").click();
  await expect.poll(number).toBe(now + 1);
  await page.getByTestId("rotation-prev").click();
  await expect.poll(number).toBe(now);
  await line.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(number, "arrow keys work too").toBe(now + 1);
  const chosen = (await look.innerText()).split("\n").map((t) => t.trim());
  await page.getByTestId("rotation-edit").click();
  await expect(page.getByTestId("look-title")).toBeVisible();
  expect(chosen).toContain(await page.getByTestId("look-title").innerText());
  expect((await figure(page)).height).toBeGreaterThan(100);
  expect((await drawn(page)).length).toBeGreaterThanOrEqual(3);
});
