// Shared by the account walkthroughs. Uses the running dev server; people are made up and live only in the local database.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const root = join(import.meta.dirname, "..", "..", "..");
export const base = process.env.FORME_URL ?? "http://localhost:3000";
export const shots = join(root, "screens", "tmp", "accounts");
mkdirSync(shots, { recursive: true });
export const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
export const stamp = Date.now().toString(36);
export const person = (name) => ({ name, email: `walk-${name}-${stamp}@example.com`, password: `Walk-${name}-${stamp}` });
/** Asks for the moderator role the way supabase/grant-moderator.mjs does while the server runs. */
export const grant = (email) => writeFileSync(join(root, process.env.FORME_DATA_DIR ?? ".data", "grant-moderator"), email);

const failures = [];
export const check = (what, ok, extra = "") => { console.log(`${ok ? "ok   " : "FAIL "} ${what}${ok ? "" : ` ${extra}`}`); if (!ok) failures.push(what); };
export async function open(size = "1440x900") {
  const [width, height] = size.split("x").map(Number), phone = width < 768;
  const context = await browser.newContext({ baseURL: base, viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  const page = await context.newPage();
  page.on("pageerror", (e) => check("no exception", false, e.message.slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") console.log(`      console: ${m.text().slice(0, 220)}`); });
  page.setDefaultTimeout(25_000);
  return page;
}
export const go = async (page, path) => { await page.goto(path, { waitUntil: "load", timeout: 60_000 }); await page.locator('main:not([aria-busy="true"]), [data-testid=stage]').first().waitFor(); };
export async function shot(page, name, full = false) {
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 1) check(`${name}: no sideways scrolling`, false, `${over}px`);
  await page.screenshot({ path: join(shots, `${name}.png`), fullPage: full });
}
export async function enter(page, who, mode) {
  await go(page, "/profile");
  if (mode === "up") await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel(/^Password/).fill(who.password);
  await page.getByTestId("account-submit").click();
  if (mode === "up") {
    // The link from the development mailbox, opened in the same browser as a person would.
    let link;
    for (let i = 0; i < 40 && !link; i++) { await page.waitForTimeout(500); link = (await (await page.request.get(`/api/auth/dev-mail?email=${encodeURIComponent(who.email)}`)).json()).mails[0]?.link; }
    await page.goto(link);
    await go(page, "/profile");
  }
  await page.getByText(who.email).first().waitFor();
}
export async function synced(page) { await page.getByText(/^Synced at/).waitFor(); }
/** Runs a walkthrough and always closes the browser. */
export async function walk(steps) {
  try { await steps(); } catch (e) { check("walkthrough finished", false, String(e.message).split("\n").slice(0, 6).join(" | ")); } finally { await browser.close(); }
  console.log(failures.length ? `${failures.length} failed` : "all passed");
  process.exitCode = failures.length ? 1 : 0;
}
