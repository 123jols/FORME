import { test } from "@playwright/test";
import { journey } from "./my-wardrobe";

test("My Wardrobe in twenty-two steps, phone", async ({ page }) => {
  test.setTimeout(600_000);
  await journey(page, { name: "phone", press: (t) => t.tap() }, (n, body) => test.step(n, body));
});
