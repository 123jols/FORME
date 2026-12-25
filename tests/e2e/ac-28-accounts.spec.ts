import { expect, test, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import sharp from "sharp";
import { DEFAULT_PROFILE } from "@/data/body";

const base = process.env.FORME_URL ?? "http://localhost:3000";
const person = (name: string) => ({ email: `qa-${name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@example.com`, password: `Qa-${name}-${crypto.randomUUID()}` });
type Person = ReturnType<typeof person>;
const headers = { Origin: base, "Sec-Fetch-Site": "same-origin" };
const coat = () => sharp({ create: { width: 400, height: 500, channels: 3, background: "#7a1f2b" } }).jpeg().toBuffer();

test("AC28 the server keeps closet, measurements and photos of one account from everybody else", async ({ playwright }) => {
  const client = () => playwright.request.newContext({ baseURL: base, extraHTTPHeaders: headers });
  const [ana, ben, guest] = await Promise.all([client(), client(), client()]);
  for (const [c, who] of [[ana, person("ana")], [ben, person("ben")]] as const) {
    const r = await c.post("/api/auth/sign-up", { data: who });
    expect(r.status(), await r.text()).toBe(200);
  }
  const now = new Date().toISOString(), id = `qa-${crypto.randomUUID()}`, secret = `Private coat ${id}`;
  const closet = { id, name: secret, slot: "outerwear", type: "coat", colors: ["#7a1f2b"], season: ["cool"], occasions: ["daily"], worn: [], laundry: "clean", favorite: false, createdAt: now, updatedAt: now };
  const profile = { ...DEFAULT_PROFILE, id: `p-${id}`, name: `Private body ${id}`, updatedAt: now };
  for (const [kind, data] of [["closet", closet], ["profiles", profile]] as const) {
    const r = await ana.put(`/api/library/${kind}/${data.id}`, { data });
    expect(r.status(), await r.text()).toBe(200);
    expect(await (await ana.get(`/api/library/${kind}/${data.id}`)).text(), "the owner reads it back").toContain(data.name);
  }
  const up = await ana.post("/api/uploads?kind=closet", { multipart: { file: { name: "coat.jpg", mimeType: "image/jpeg", buffer: await coat() } } });
  expect(up.status(), await up.text()).toBe(200);
  const image = (await up.json()) as { id: string; path: string; url: string };
  expect((await ana.get(image.url)).status(), "the owner's signed link opens").toBe(200);

  const reads = async (who: string, c: APIRequestContext, signedOut: boolean) => {
    for (const path of [`/api/library/closet/${id}`, `/api/library/profiles/p-${id}`, `/api/uploads/${image.id}`]) {
      const r = await c.get(path);
      expect(r.status(), `${who} at ${path}`).toBeGreaterThanOrEqual(400);
      expect(await r.text(), `${who} at ${path}`).not.toContain(id);
    }
    for (const path of ["/api/library/closet", "/api/library/profiles", "/api/uploads"]) {
      const r = await c.get(path);
      if (signedOut) expect(r.status(), path).toBe(401);
      const body = await r.text();
      expect(body, `${who} at ${path}`).not.toContain(id);
      expect(body, `${who} at ${path}`).not.toContain(image.path);
    }
    const urls = await (await c.post("/api/uploads/urls", { data: { paths: [image.path] } })).text();
    expect(urls, `${who} asks for a link to the photo`).not.toContain("sig");
    const synced = await c.post("/api/sync", { data: { cursor: 0, records: {}, deleted: {}, restored: [], taste: [], pull: true } });
    expect(await synced.text(), `${who} syncs from zero`).not.toContain(id);
  };
  await reads("another account", ben, false);
  await reads("a guest", guest, true);
  const bare = new URL(image.url, base);
  expect((await guest.get(bare.pathname)).status(), "the photo without its signature").toBeGreaterThanOrEqual(400);

  // Writing over or deleting somebody else's row must not reach it either.
  await ben.put(`/api/library/closet/${id}`, { data: { ...closet, name: "Taken over", updatedAt: new Date(Date.now() + 60_000).toISOString() } });
  await ben.delete(`/api/library/closet/${id}`);
  await ben.delete(`/api/uploads/${image.id}`);
  await ben.post("/api/sync", { data: { cursor: 0, records: {}, deleted: { [id]: new Date(Date.now() + 120_000).toISOString() }, restored: [], taste: [], pull: false } });
  expect(await (await ana.get(`/api/library/closet/${id}`)).text(), "the coat is unchanged").toContain(secret);
  expect((await ana.get(image.url)).status(), "the photo is still there").toBe(200);

  // A page on another site cannot act for a signed-in person.
  const foreign = await ana.put(`/api/library/closet/${id}`, { data: { ...closet, name: "From elsewhere" }, headers: { Origin: "https://evil.example", "Sec-Fetch-Site": "cross-site" } });
  expect(foreign.status()).toBe(403);
  await Promise.all([ana, ben, guest].map((c) => c.dispose()));
});

async function account(browser: Browser, who: Person, mode: "up" | "in") {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await page.goto("/profile");
  if (mode === "up") await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel(/^Password/).fill(who.password);
  await page.getByTestId("account-submit").click();
  await expect(page.getByText(who.email).first()).toBeVisible({ timeout: 30_000 });
  return page;
}
async function addCoat(page: Page, name: string) {
  await page.goto("/closet");
  await page.getByTestId("closet-add").click();
  await page.getByTestId("closet-file").setInputFiles({ name: "coat.jpg", mimeType: "image/jpeg", buffer: await coat() });
  await expect(page.getByAltText("Your photo")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByTestId("closet-save").click();
  await expect(page.getByText(name).first()).toBeVisible();
}

test("AC28 in the app: a closet follows its owner to another browser and nobody else", async ({ browser }) => {
  test.setTimeout(240_000);
  const ana = person("ana"), name = `Wool coat ${Math.random().toString(36).slice(2, 8)}`;
  const first = await account(browser, ana, "up");
  await addCoat(first, name);
  await first.waitForLoadState("networkidle");
  const second = await account(browser, ana, "in");
  await second.goto("/closet");
  const item = second.locator('[data-testid^="closet-item-"]').filter({ hasText: name });
  await expect(item, "her other browser shows the coat").toBeVisible({ timeout: 40_000 });
  await expect.poll(() => item.locator("img").first().evaluate((i: HTMLImageElement) => i.naturalWidth), { message: "with its photo", timeout: 20_000 }).toBeGreaterThan(100);
  const ben = await account(browser, person("ben"), "up");
  await ben.goto("/closet");
  await ben.waitForLoadState("networkidle");
  await expect(ben.getByText(name)).toHaveCount(0);
  for (const p of [first, second, ben]) await p.context().close();
});
