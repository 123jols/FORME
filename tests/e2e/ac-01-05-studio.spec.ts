import { expect, test } from "@playwright/test";
import { changed, drag, drawn, figure, measure, openStudio, setMeasure, settled, stage, watchErrors, yaw } from "./helpers";

test("AC1 the studio opens without registration", async ({ page }) => {
  const errors = watchErrors(page);
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/$/);
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  await expect(page.getByRole("dialog"), "nothing stands between a guest and the studio").toHaveCount(0);
  await expect(page.getByLabel(/password/i)).toHaveCount(0);
  await expect(page.getByTestId("save-outfit")).toBeEnabled();
  expect(errors).toEqual([]);
});

test("AC2 the mannequin is dressed in look 001 and fills the canvas", async ({ page }) => {
  await openStudio(page);
  await expect(page.getByTestId("look-title")).toHaveText("Brown Study");
  const worn = await drawn(page);
  for (const id of ["leather-jacket-brown", "tee-heavyweight", "wide-denim", "retro-sneakers"]) expect(worn).toContain(id);
  await settled(stage(page));
  const body = await figure(page), canvas = (await stage(page).boundingBox())!;
  const share = body.height / canvas.height;
  expect(share, "share of the canvas height, spec section 10").toBeGreaterThanOrEqual(0.75);
  expect(share).toBeLessThanOrEqual(0.82);
  expect(body.y, "head inside the picture").toBeGreaterThan(canvas.y);
  expect(body.y + body.height, "shoes inside the picture").toBeLessThan(canvas.y + canvas.height);
});

test("AC3 the mannequin turns through 360 degrees", async ({ page }) => {
  await openStudio(page);
  const front = await settled(stage(page));
  const box = (await stage(page).boundingBox())!, y = box.y + box.height * 0.45;
  let turned = 0, last = await yaw(page);
  const views = [front];
  for (let i = 0; i < 24 && turned < 360; i++) {
    await drag(page, { x: box.x + box.width * 0.4, y }, { x: box.x + box.width * 0.6, y });
    views.push(await settled(stage(page)));
    const now = await yaw(page);
    expect(now - last, "each drag to the right turns the same way").toBeGreaterThan(5);
    turned += now - last;
    last = now;
  }
  expect(turned, "total rotation in degrees").toBeGreaterThanOrEqual(360);
  expect(await changed(front, views[Math.floor(views.length / 2)])).toBeGreaterThan(0.02);
  // The three view buttons end at the angle they name.
  for (const [id, degrees] of [["front", 0], ["side", -90], ["back", 180]] as const) {
    await page.getByTestId(`view-${id}`).click();
    await settled(stage(page));
    const off = (((await yaw(page)) - degrees) % 360 + 540) % 360 - 180;
    expect(Math.abs(off), `${id} view`).toBeLessThan(1.5);
  }
});

test("AC4 and AC5 height and weight reshape the body and the clothes, without uniform scaling", async ({ page }) => {
  await openStudio(page);
  const worn = await drawn(page);
  await page.getByTestId("open-body").click();
  await expect(page).toHaveURL(/\/body/);
  const image = await settled(stage(page)), before = await measure(page);

  await setMeasure(page, "height", Math.round(before.heightCm) + 15);
  const tall = await settled(stage(page)), taller = await measure(page);
  expect(taller.heightCm - before.heightCm).toBeGreaterThan(12);
  expect(taller.heightCm - before.heightCm).toBeLessThan(18);
  expect(await changed(image, tall)).toBeGreaterThan(0.01);

  const weight = Number(await page.getByTestId("measure-weight").getAttribute("aria-valuenow"));
  await setMeasure(page, "weight", weight + 25);
  const heavy = await settled(stage(page)), heavier = await measure(page);
  expect(await changed(tall, heavy)).toBeGreaterThan(0.01);
  expect(Math.abs(heavier.heightCm - taller.heightCm), "weight must not make anyone taller").toBeLessThan(1);
  const grew = { chest: heavier.chestCm / taller.chestCm, waist: heavier.waistCm / taller.waistCm, hip: heavier.hipCm / taller.hipCm };
  expect(heavier.waistCm - taller.waistCm).toBeGreaterThan(8);
  expect(grew.waist, "the waist gains more than the chest").toBeGreaterThan(grew.chest);
  expect(Math.max(...Object.values(grew)) - Math.min(...Object.values(grew)), "a body does not scale evenly").toBeGreaterThan(0.02);

  const wider = worn.filter((id) => heavier.garments[id]?.width > taller.garments[id]?.width + 0.5);
  expect(wider.length, "garments that widened with the body").toBeGreaterThanOrEqual(2);
  await expect(page.getByText(/approximat|estimate/i).first(), "the limits are explained").toBeVisible();
});
