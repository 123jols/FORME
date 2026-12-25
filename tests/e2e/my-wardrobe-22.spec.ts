import { expect, test } from "@playwright/test";
import { centre, journey } from "./my-wardrobe";
import { openStudio, settled, stage } from "./helpers";

test("My Wardrobe in twenty-two steps, desktop", async ({ page }) => {
  test.setTimeout(600_000);
  await journey(page, { name: "desktop", press: (t) => t.click() }, (n, body) => test.step(n, body));
});

test("a click on the 3D drawer opens it and another closes it", async ({ page }) => {
  await openStudio(page);
  await page.getByTestId("open-my-wardrobe").click();
  await settled(stage(page));
  const drawer = page.getByTestId("unit-drawer-1");
  for (const open of ["true", "false"]) {
    const p = await centre(page, "drawer-1");
    await page.mouse.click(p.x, p.y);
    await expect(drawer).toHaveAttribute("aria-expanded", open);
    await settled(stage(page));
  }
});
