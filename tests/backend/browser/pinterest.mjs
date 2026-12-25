// node scripts/heavy.mjs gpu -- node tests/backend/browser/pinterest.mjs [pin address]
// Import fit with a public pin. Asks Pinterest once per screen size.
import { check, go, open, shot, walk } from "./kit.mjs";

const PIN = process.argv[2] ?? "https://ph.pinterest.com/pin/1115626138948595787/";
await walk(async () => {
  for (const size of ["390x844", "1440x900"]) {
    const page = await open(size), w = size.split("x")[0];
    await go(page, "/import");
    await page.getByText("Pinterest", { exact: true }).click();
    await page.getByTestId("import-pin").fill("https://example.com/pin/1");
    await page.getByRole("button", { name: "Open the pin" }).click();
    check(`${w}: another address is turned away`, await page.getByRole("alert").first().isVisible());
    await page.getByTestId("import-pin").fill(PIN);
    await page.getByRole("button", { name: "Open the pin" }).click();
    await page.getByRole("link", { name: "Open on Pinterest" }).waitFor();
    const wide = await page.locator('img[src^="/api/shop/image"]').evaluate(async (i) => { await i.decode(); return i.naturalWidth; });
    check(`${w}: the preview shows`, wide > 100, String(wide));
    await shot(page, `pin-${w}`, true);
    await page.getByRole("button", { name: "Use the preview" }).click();
    await page.getByRole("button", { name: "Start over" }).waitFor();
    await shot(page, `pin-photo-${w}`);
    await page.getByRole("button", { name: "Start over" }).click();
  }
});
