import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { drawn, openStudio, stage, watchErrors } from "./helpers";

const reference = join(process.cwd(), "docs/reference/4.png");
const openImport = async (page: Page) => { await page.getByTestId("open-import").click(); await expect(page).toHaveURL(/\/import/); };
/** The real detector runs in the browser. The first time it downloads its weights, which can take minutes. */
async function analyze(page: Page) {
  await page.getByTestId("import-file").setInputFiles(reference);
  await page.getByTestId("import-submit").click();
  await expect(page.getByTestId("import-confirm")).toBeVisible({ timeout: 240_000 });
}

test("AC17 and AC18 a reference photograph becomes a worn outfit", async ({ page }) => {
  test.setTimeout(420_000);
  await openStudio(page);
  const before = await drawn(page);
  await openImport(page);
  await analyze(page);
  // The photograph shows a grey sweatshirt, dark trousers and black shoes, twice.
  const found = await page.getByRole("region", { name: "Pieces found" }).getByRole("listitem").allInnerTexts();
  expect(found.length, found.join(" / ")).toBeGreaterThanOrEqual(3);
  await page.getByTestId("import-confirm").click();
  for (const mode of ["Recreate", "Remix", "My closet"]) await expect(page.getByRole("button", { name: mode }).or(page.getByRole("radio", { name: mode })).first()).toBeVisible();
  await expect(page.getByText(/approximate/i).first(), "stand-ins are called approximate").toBeVisible();
  await page.getByTestId("import-apply").click();
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 60_000 });
  await expect.poll(() => drawn(page), { timeout: 30_000 }).not.toEqual(before);
  expect((await drawn(page)).length).toBeGreaterThanOrEqual(3);
});

test("AC19 a TikTok link shows its source and leads on to a screenshot", async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto("/import");
  await page.getByRole("button", { name: "TikTok", exact: true }).click();
  const url = "https://www.tiktok.com/@scout2015/video/6718335390845095173";
  await page.getByTestId("import-link").fill(url);
  await page.keyboard.press("Enter");
  // The real endpoint is used. When TikTok cannot be reached the page must say so and offer the same way on.
  const credit = page.locator('a[href*="tiktok.com"]').first(), refused = page.getByRole("alert").filter({ hasText: /tiktok|connection/i });
  await expect(credit.or(refused).first()).toBeVisible({ timeout: 45_000 });
  if (await credit.isVisible()) {
    await expect(credit).toHaveAttribute("href", /tiktok\.com\/@scout2015/);
    await expect(page.getByText(/screenshot/i).first(), "the way on is explained").toBeVisible();
    await page.getByRole("button", { name: "Add the screenshot" }).click();
  } else await page.getByRole("button", { name: "Photo", exact: true }).click();
  await analyze(page);
});

test("AC19 links that are not TikTok, and dangerous ones, are refused with a reason", async ({ page }) => {
  await page.goto("/import");
  await page.getByRole("button", { name: "TikTok", exact: true }).click();
  for (const bad of ["not a link", "https://example.com/video/1", "http://127.0.0.1:3000/", "https://tiktok.com.evil.example/@a/video/1", "file:///c:/windows/win.ini", "javascript:alert(1)"]) {
    await page.getByTestId("import-link").fill(bad);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").first(), bad).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("iframe"), bad).toHaveCount(0);
    // The server must refuse on its own, whatever the page does.
    const r = await page.request.post("/api/import/tiktok", { data: { url: bad }, headers: { Origin: new URL(page.url()).origin } });
    expect(r.status(), `server on ${bad}`).toBeGreaterThanOrEqual(400);
    expect(r.status(), `server on ${bad}`).toBeLessThan(500);
  }
});

test("AC26 without AI credentials nothing pretends to be AI and everything still works", async ({ page }) => {
  const status = (await (await page.request.get("/api/ai/status")).json()) as { claude: { available: boolean; reason?: string } };
  test.skip(status.claude.available, "this server has a key");
  expect(status.claude.reason, "the reason is told").toMatch(/key|set up|configured/i);
  const refused = await page.request.post("/api/ai/stylist", { data: {}, headers: { Origin: process.env.FORME_URL ?? "http://localhost:3000" } });
  expect(refused.status(), "a call without a key fails cleanly").toBeGreaterThanOrEqual(400);
  expect((await refused.json()) as object).toHaveProperty("error.message");
  const errors = watchErrors(page);
  await page.goto("/stylist");
  await page.getByTestId("stylist-text").fill("Something light for a hot day in Cebu, under 5000 pesos, keep the sneakers");
  await page.getByTestId("stylist-submit").click();
  await expect(page.locator('[data-testid^="stylist-look-"]')).toHaveCount(3, { timeout: 20_000 });
  await expect(page.getByText(/by rules on this device, not by AI/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /ask claude/i }), "no button that cannot work").toHaveCount(0);
  await page.goto("/import");
  await page.getByTestId("import-file").setInputFiles(reference);
  await expect(page.getByRole("button", { name: /with claude/i })).toHaveCount(0);
  await page.getByRole("button", { name: "Add them by hand" }).click();
  await page.getByRole("button", { name: "Add a piece" }).click();
  await page.getByTestId("import-confirm").click();
  await expect(page.getByTestId("import-apply"), "the manual way reaches a result").toBeEnabled();
  expect(errors).toEqual([]);
});

test("AC27 unusable files are refused and the page keeps working", async ({ page }) => {
  await page.goto("/import");
  const cases = [
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
    { name: "fake.png", mimeType: "image/png", buffer: Buffer.from("this is not a picture") },
    { name: "empty.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(0) },
    { name: "script.svg", mimeType: "image/svg+xml", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>document.title="owned"</script></svg>') },
    { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(45 * 1024 * 1024, 0xff) },
  ];
  for (const file of cases) {
    await page.getByTestId("import-file").setInputFiles(file);
    await expect(page.getByRole("alert").first(), file.name).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId("import-submit"), `${file.name} must not get as far as the analysis`).toHaveCount(0);
  }
  expect(await page.title()).not.toBe("owned");
  await page.getByTestId("import-file").setInputFiles(reference);
  await expect(page.getByTestId("import-submit"), "a good picture works after the bad ones").toBeEnabled();
});

test("AC27 the closet refuses unusable photos too", async ({ page }) => {
  await page.goto("/closet");
  await page.getByTestId("closet-add").click();
  await page.getByTestId("closet-file").setInputFiles({ name: "fake.png", mimeType: "image/png", buffer: Buffer.from("this is not a picture") });
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page.getByAltText("Your photo")).toHaveCount(0);
});
