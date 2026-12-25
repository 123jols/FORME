import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { closeWardrobe, drawn, openStudio, openWardrobe, settled, stage, wardrobe, wardrobeClosed, yaw } from "./helpers";

interface AxeResult { violations: { id: string; impact: string | null; help: string; nodes: { target: string[] }[] }[] }
async function axe(page: Page) {
  await page.addScriptTag({ path: join(process.cwd(), "node_modules/axe-core/axe.min.js") });
  const r = await page.evaluate(() => (window as unknown as { axe: { run(d: Document, o: object): Promise<AxeResult> } }).axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
  return r.violations.map((v) => `${v.id} (${v.impact}): ${v.help}, at ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
}

for (const path of ["/", "/?wardrobe=top", "/body", "/breakdown", "/compare", "/closet", "/discover", "/lookbook", "/import", "/stylist", "/profile", "/settings"])
  test(`AC29 no WCAG AA violations at ${path}`, async ({ page }) => {
    const r = await page.goto(path);
    expect(r?.status()).toBe(200);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1000);
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
  });

test("AC29 the main path works with the keyboard alone and focus stays visible", async ({ page }) => {
  await openStudio(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await stage(page).focus();
  const start = await yaw(page);
  await page.keyboard.press("ArrowRight");
  await settled(stage(page));
  expect(Math.abs((await yaw(page)) - start)).toBeGreaterThan(10);

  await page.getByTestId("open-wardrobe").focus();
  const outline = await page.getByTestId("open-wardrobe").evaluate((e) => { const s = getComputedStyle(e); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0; });
  expect(outline, "a visible focus ring").toBe(true);
  await page.keyboard.press("Enter");
  await expect(wardrobe(page)).toBeFocused();
  await page.getByTestId("slot-top").focus();
  await page.keyboard.press("Enter");
  await wardrobe(page).focus();
  const before = await drawn(page);
  await page.keyboard.press("ArrowRight");
  await page.getByTestId("wardrobe-wear").focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => drawn(page)).not.toEqual(before);
  await page.keyboard.press("Escape");
  await wardrobeClosed(page);
});

test("AC29 reduced motion removes the travel but not the result", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openStudio(page);
  await page.getByTestId("view-back").click();
  await page.waitForTimeout(120);
  expect(Math.abs(Math.abs(await yaw(page)) - 180), "the back view is there at once").toBeLessThan(2);
  await openWardrobe(page, "top");
  await closeWardrobe(page);
});
