import { join } from "node:path";
import { expect, type Locator, type Page } from "@playwright/test";
import sharp from "sharp";
import { checkPoster, drawn, figure, middle, openStudio, saveLook, savedLooks, settled, stage } from "./helpers";

/**
 * SPEC_MY_WARDROBE section 17, all 22 steps in order. The same path runs with a mouse and with a finger.
 * expect.soft marks what the 3D furniture and the scanner must show: a fault there fails the test, and the later steps still get their turn.
 */
export interface Hand { name: "desktop" | "phone"; press(target: Locator): Promise<void> }

const PRINT = { r: 226, g: 88, b: 34 };
/** How orange a pixel is, tolerant of studio light and cloth shading. */
const orange = (r: number, g: number, b: number) => r > 120 && r - g > 45 && r - b > 60 && g >= b - 12;
const green = (r: number, g: number, b: number) => g > r + 4 && g > b + 2;

/** A real photograph of a tee on a backdrop, dyed forest green, with an orange block print. A stand-in for the user's own photo. */
export async function shirtPhoto() {
  const cut = { left: 527, top: 520, width: 209, height: 235 }, width = 1045, height = 1175;
  const { data } = await sharp(join(process.cwd(), "docs/reference/2.png")).extract(cut).resize(width, height, { kernel: "lanczos3" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { data: mask } = await sharp(Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%"/><path fill="#fff" d="M385 82 Q505 100 625 82 L850 150 Q950 330 1005 530 L835 604 L822 560 L826 1136 L192 1136 L188 560 L172 604 L16 530 Q70 330 160 150 Z"/></svg>`,
  )).blur(3).removeAlpha().extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(width * height * 3), dye = [0.24, 0.42, 0.3], ink = [PRINT.r / 255, PRINT.g / 255, PRINT.b / 255];
  for (let i = 0; i < width * height; i++) {
    const x = i % width, y = (i - x) / width, k = mask[i] / 255, printed = x > 380 && x < 640 && y > 380 && y < 600;
    // The picture's own caption line is not part of the photo.
    const line = k < 0.5 && Math.min(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]) < 190;
    for (let c = 0; c < 3; c++) { const v = line ? [222, 216, 206][c] : data[i * 3 + c]; out[i * 3 + c] = Math.round(v * (1 - k) + v * (printed ? ink : dye)[c] * k); }
  }
  return sharp(out, { raw: { width, height, channels: 3 } }).jpeg({ quality: 92 }).toBuffer();
}

/** Share of pixels that match, and the share that is see-through, from what the browser really shows in an <img>. */
async function look(img: Locator) {
  const url = await img.evaluate(async (el) => {
    const i = el as HTMLImageElement;
    await i.decode();
    const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight;
    c.getContext("2d")!.drawImage(i, 0, 0);
    return c.toDataURL("image/png");
  });
  return share(Buffer.from(url.split(",")[1], "base64"));
}
async function share(png: Buffer) {
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let seen = 0, clear = 0, print = 0, cloth = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 24) { clear++; continue; }
    seen++;
    if (orange(data[i], data[i + 1], data[i + 2])) print++; else if (green(data[i], data[i + 1], data[i + 2])) cloth++;
  }
  return { clear: clear / (seen + clear), print: print / Math.max(1, seen), cloth: cloth / Math.max(1, seen) };
}
/** The part of the screen inside a box, as a person sees it. */
async function patch(page: Page, b: { x: number; y: number; width: number; height: number }) {
  const v = page.viewportSize()!, x = Math.max(0, b.x), y = Math.max(0, b.y);
  return share(await page.screenshot({ clip: { x, y, width: Math.min(v.width, b.x + b.width) - x, height: Math.min(v.height, b.y + b.height) - y } }));
}

const unit = (page: Page, name: string) => page.locator('[data-testid^="unit-"][data-kind]').filter({ hasText: name }).first();
const owned = (page: Page, id: string) => page.getByTestId(`owned-${id}`);
const boxes = (page: Page) => page.evaluate(() => window.__forme!.stage.railBounds() as Record<string, { x: number; y: number; width: number; height: number }>);
const toastSays = (page: Page, what: RegExp) => expect(page.getByTestId("toast")).toContainText(what);
const ids = async (at: Locator) => ((await at.getAttribute("data-items")) ?? "").split(",").filter(Boolean);

export async function journey(page: Page, hand: Hand, step: (name: string, body: () => Promise<void>) => Promise<void>) {
  const picture = (n: string) => page.screenshot({ path: join(process.cwd(), "screens/my-wardrobe", `${hand.name}-${n}.png`) });
  const { press } = hand, tap = (id: string) => press(page.getByTestId(id));

  /** Something owned, typed in by hand. Returns its id. */
  async function addByHand(name: string, category: string, garment: string, kind: string) {
    await tap("wardrobe-add"); await tap("add-manual");
    await page.getByTestId("item-name").fill(name);
    await page.getByTestId("item-category").fill(category);
    await page.getByTestId("item-garment").selectOption(garment);
    await tap("item-confirm");
    await press(page.locator(`[data-testid^="store-"][data-kind="${kind}"]`).first());
    const row = page.locator('[data-testid^="owned-"]').filter({ hasText: name }).first();
    await expect(row, `${name} lies where it was put`).toBeVisible();
    return (await row.getAttribute("data-testid"))!.slice("owned-".length);
  }
  const openUnit = async (name: string) => { const u = unit(page, name); if ((await u.getAttribute("aria-expanded")) !== "true") await press(u); await expect(u).toHaveAttribute("aria-expanded", "true"); };
  /** Lifts a piece out. A second press would put it back, so an open sheet is left alone. */
  const inspect = async (id: string) => { const piece = owned(page, id); if ((await piece.getAttribute("aria-current")) !== "true") await press(piece); await expect(page.getByTestId("item-sheet")).toBeVisible(); };
  let shirt = "", grey = "", drawer = "", template = "";

  await step("1 open My Wardrobe", async () => {
    await openStudio(page);
    await tap("open-my-wardrobe");
    await expect(page.getByRole("region", { name: "My Wardrobe" })).toHaveCount(1);
    await settled(stage(page));
    expect.soft(Object.keys(await boxes(page)).filter((k) => /^(drawer|shelf|cabinet|tray|rail)-/.test(k)).length, "furniture standing in the studio").toBeGreaterThanOrEqual(8);
    await picture("01-overview");
  });
  await step("2 create a drawer named Everyday Shirts", async () => {
    await tap("unit-add");
    await tap("unit-kind-drawer");
    await page.getByTestId("unit-name").fill("Everyday Shirts");
    await tap("unit-save");
    await expect(unit(page, "Everyday Shirts")).toBeVisible();
    drawer = (await unit(page, "Everyday Shirts").getAttribute("data-testid"))!.slice("unit-".length);
    await expect.soft.poll(async () => Object.keys(await boxes(page)), "the new drawer is real furniture").toContain(drawer);
  });
  await step("3 upload a photograph of a shirt", async () => {
    await tap("wardrobe-add");
    for (const way of ["photo", "gallery", "scan", "product", "paste", "manual", "inspiration", "outfit"]) await expect(page.getByTestId(`add-${way}`)).toBeVisible();
    await page.getByTestId("scan-file").setInputFiles({ name: "my-shirt.jpg", mimeType: "image/jpeg", buffer: await shirtPhoto() });
    await expect(page.getByTestId("item-name")).toBeVisible({ timeout: 60_000 });
    await expect.soft(page.getByTestId("scan-cutout"), "the scanner shows the cut-out shirt").toBeVisible({ timeout: 25_000 });
  });
  await step("4 the background is gone, the shirt and its print are not", async () => {
    const byHand = page.getByRole("button", { name: "Remove the background" }), img = page.getByTestId("scan-cutout").or(page.getByRole("img", { name: "Your photo" })).first();
    if (await byHand.isVisible()) { await press(byHand); await expect(byHand).toBeEnabled({ timeout: 90_000 }); }
    const cut = await look(img);
    expect.soft(cut.clear, "see-through share").toBeGreaterThan(0.2);
    expect.soft(cut.clear).toBeLessThan(0.75);
    expect.soft(cut.cloth, "green cloth in what is left").toBeGreaterThan(0.6);
    expect.soft(cut.print, "orange print in what is left").toBeGreaterThan(0.04);
    await picture("04-cutout");
  });
  await step("5 confirm the details", async () => {
    await expect.soft(page.getByTestId("item-garment"), "the photo alone suggests what it is").toBeVisible();
    await page.getByTestId("item-name").fill("Forest print tee");
    await page.getByTestId("item-category").fill("T-shirt");
    template = await page.getByTestId("item-garment").inputValue();
    expect.soft(template, "a similar 3D shape was matched").not.toBe("");
    if (!template) { template = "tee-heavyweight"; await page.getByTestId("item-garment").selectOption(template); }
    await tap("item-confirm");
  });
  await step("6 store it in the drawer", async () => {
    await tap(`store-${drawer}`);
    await openUnit("Everyday Shirts");
    const row = page.locator('[data-testid^="owned-"]').filter({ hasText: "Forest print tee" });
    await expect(row).toHaveCount(1);
    shirt = (await row.getAttribute("data-testid"))!.slice("owned-".length);
    await settled(stage(page));
    const b = (await boxes(page))[shirt];
    expect.soft(b, "a folded shirt lies in the 3D drawer").toBeTruthy();
    if (b) expect.soft((await patch(page, b)).cloth, "in its own colour").toBeGreaterThan(0.25);
    await picture("06-drawer");
  });
  await step("7 close the drawer", async () => {
    const open = (await boxes(page))[drawer];
    await press(unit(page, "Everyday Shirts"));
    await expect(unit(page, "Everyday Shirts")).toHaveAttribute("aria-expanded", "false");
    await settled(stage(page));
    const all = await boxes(page);
    expect.soft(all[shirt], "nothing is drawn in a closed drawer").toBeUndefined();
    if (all[drawer] && open) expect.soft(Math.abs(all[drawer].y - open.y) + Math.abs(all[drawer].width - open.width), "the drawer or the camera moved").toBeGreaterThan(4);
  });
  await step("8, 9 and 10 refresh, reopen, the shirt is still there", async () => {
    await page.reload();
    await openStudio(page);
    await tap("open-my-wardrobe");
    await openUnit("Everyday Shirts");
    await expect(owned(page, shirt)).toBeVisible();
    await expect(owned(page, shirt)).toContainText("Forest print tee");
  });
  await step("11 and 12 select it and see every representation", async () => {
    await inspect(shirt);
    const pictures = new Map<string, Buffer>();
    for (const view of ["flat", "hanging", "ghost", "mannequin"]) {
      const way = page.getByTestId(`view-${view}`);
      await expect.soft(way, `can be shown as ${view}`).toBeVisible({ timeout: 4_000 });
      if (!(await way.isVisible())) continue;
      await press(way);
      await expect(page.getByTestId(`view-${view}`)).toHaveAttribute("aria-pressed", "true");
      await settled(stage(page));
      pictures.set(view, await page.screenshot());
      await picture(`12-${view}`);
    }
    expect(new Set([...pictures.values()].map((b) => b.toString("base64"))).size, "every view is a different picture").toBe(pictures.size);
    await expect.soft(page.getByTestId("item-sheet"), "the stand-in shape is called what it is").toContainText(/similar 3D shape/i);
    await tap("view-flat");
    const flat = page.getByTestId("item-photo");
    await expect(flat).toBeVisible();
    expect((await look(flat)).print, "the saved photograph kept its print").toBeGreaterThan(0.04);
  });
  await step("13 put it on the mannequin", async () => {
    await tap("item-wear");
    await expect.poll(() => drawn(page)).toContain(template);
    await settled(stage(page));
    const b = await page.evaluate((id) => window.__forme!.stage.screenBounds()[id], template), worn = await patch(page, b);
    expect.soft(worn.cloth, "worn in the user's own colour").toBeGreaterThan(0.2);
    expect.soft(worn.print, "with the user's own print").toBeGreaterThan(0.01);
    await picture("13-worn");
  });
  await step("14 and 15 personal trousers and shoes", async () => {
    await openUnit("Jeans and Trousers");
    const jeans = await addByHand("My wide jeans", "Jeans", "wide-denim", "drawer");
    await inspect(jeans); await tap("item-wear");
    const shoes = await addByHand("My court shoes", "Sneakers", "court-sneakers", "cabinet");
    await inspect(shoes); await tap("item-wear");
    await expect.poll(() => drawn(page)).toEqual(expect.arrayContaining([template, "wide-denim", "court-sneakers"]));
  });
  let final: string[] = [];
  await step("16 save the outfit and find it again", async () => {
    await tap("wardrobe-leave");
    const body = await figure(page);
    expect(body.y, "head in the picture").toBeGreaterThanOrEqual(0);
    final = await drawn(page);
    await saveLook(page);
    await page.goto("/lookbook");
    await expect(savedLooks(page).first()).toBeVisible();
    await openStudio(page);
    await tap("open-my-wardrobe");
  });
  await step("17 into the laundry basket", async () => {
    grey = await addByHand("Plain grey tee", "T-shirt", "tee-heavyweight", "drawer");
    // Two more pairs, so that three different outfits without the shirt are possible.
    await addByHand("My loafers", "Loafers", "loafers", "cabinet");
    await addByHand("My chelsea boots", "Boots", "chelsea-boots", "cabinet");
    await openUnit("Everyday Shirts");
    await inspect(shirt); await tap("item-laundry");
    await toastSays(page, /laundry/i);
    await openUnit("Laundry");
    await expect(owned(page, shirt)).toHaveAttribute("data-laundry", "laundry");
    await picture("17-laundry");
  });
  await step("18 suggestions leave it out", async () => {
    await tap("open-today");
    const looks = page.locator('[data-testid^="today-look-"]');
    await expect(looks).toHaveCount(3, { timeout: 30_000 });
    for (let i = 0; i < 3; i++) {
      const used = await ids(looks.nth(i));
      expect(used.length).toBeGreaterThanOrEqual(3);
      expect(used, "the shirt is being washed").not.toContain(shirt);
      expect(used, "the clean top is used instead").toContain(grey);
    }
    await tap("today-close");
  });
  await step("19 and 20 clean, and back in its own drawer", async () => {
    await openUnit("Laundry");
    await inspect(shirt); await tap("item-clean");
    await expect(owned(page, shirt)).toHaveAttribute("data-laundry", /clean|ready/);
    await tap("item-return");
    await openUnit("Everyday Shirts");
    await expect(owned(page, shirt)).toBeVisible();
    await expect(owned(page, shirt)).toHaveAttribute("data-laundry", "clean");
  });
  await step("21 a new outfit from owned clothes only", async () => {
    // With the other top in the wash, only the returned shirt can be suggested.
    await press(page.getByTestId("wardrobe-overview"));
    await page.getByTestId("wardrobe-search").fill("grey tee");
    await inspect(grey); await tap("item-laundry");
    await page.getByTestId("wardrobe-search").fill("");
    await tap("open-today");
    const looks = page.locator('[data-testid^="today-look-"]');
    await expect(looks.first()).toBeVisible({ timeout: 30_000 });
    expect(await ids(looks.first())).toContain(shirt);
    await tap("today-apply-1");
    await expect.poll(() => drawn(page)).toEqual(expect.arrayContaining(final.filter((id) => id === template || /denim|sneakers/.test(id))));
    const own = await page.locator('[data-testid^="piece-"]').evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.owned ?? ""));
    expect(own.length).toBeGreaterThanOrEqual(3);
    expect(own.every(Boolean), "every piece worn is something the user owns").toBe(true);
    await picture("21-today");
  });
  await step("22 export the breakdown", async () => {
    await page.goto("/breakdown");
    await expect(page.getByTestId("breakdown-stage")).toBeVisible({ timeout: 60_000 });
    const waiting = page.waitForEvent("download", { timeout: 90_000 });
    await tap("export-poster");
    const file = join(process.cwd(), "screens/my-wardrobe", `${hand.name}-22-poster.png`);
    await (await waiting).saveAs(file);
    await checkPoster(file, 1080, 1920);
    expect.soft((await share(await sharp(file).png().toBuffer())).print, "the poster shows the user's own print").toBeGreaterThan(0.001);
  });
}

/** Direct handling: the handle opens the drawer and a folded piece is carried onto the mannequin. */
export const centre = async (page: Page, id: string) => {
  const b = (await boxes(page))[id];
  if (!b) throw new Error(`${id} is not in stage.railBounds()`);
  return middle(b);
};
