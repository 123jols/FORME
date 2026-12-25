// node scripts/heavy.mjs gpu -- node tests/visual/capture.mjs [--screens studio,closet] [--sizes 360x800,1440x900]
// Captures screens at the seven sizes of master spec section 30 and reports layout faults.
// One run stops after about 100 seconds; run it again with --resume to continue where it stopped.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";

const root = join(import.meta.dirname, "..", "..");
const out = join(root, "screens");
const base = process.env.FORME_URL ?? "http://localhost:3000";
const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1]; };
const SIZES = ["360x800", "390x844", "430x932", "768x1024", "1280x800", "1440x900", "1920x1080"];
const SCREENS = JSON.parse(readFileSync(join(import.meta.dirname, "screens.json"), "utf8"));
const sizes = arg("sizes")?.split(",") ?? SIZES;
const names = arg("screens")?.split(",") ?? Object.keys(SCREENS);
const reportFile = join(out, "report.json");
const report = existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, "utf8")) : {};
const todo = names.flatMap((n) => sizes.map((s) => [n, s]))
  .filter(([n, s]) => !process.argv.includes("--resume") || !report[`${n}-${s}`]);
mkdirSync(out, { recursive: true });

/** Runs in the page. */
function audit() {
  const faults = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) faults.push(`horizontal overflow: ${doc.scrollWidth} > ${doc.clientWidth}`);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const id = (el) => `${el.tagName.toLowerCase()}${el.dataset.testid ? `[${el.dataset.testid}]` : ""}`;
  for (const el of document.querySelectorAll("button,a[href],input:not([type=hidden]),select,textarea,[role=slider],[role=button],[role=tab]")) {
    if (!visible(el)) continue;
    const labelled = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((x) => document.getElementById(x)?.textContent ?? "").join("");
    const name = el.getAttribute("aria-label") || labelled || el.textContent || el.labels?.[0]?.textContent
      || el.querySelector("img[alt]")?.getAttribute("alt") || el.querySelector("svg title")?.textContent || el.title;
    if (!name?.trim()) faults.push(`no accessible name: ${id(el)} ${el.outerHTML.slice(0, 90)}`);
    const r = el.getBoundingClientRect();
    if (innerWidth < 768 && el.tagName !== "INPUT" && (r.width < 24 || r.height < 24)) faults.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${id(el)} "${name?.trim().slice(0, 30)}"`);
  }
  const texts = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const node = walk.currentNode;
    if (!node.textContent.trim() || !node.parentElement || !visible(node.parentElement)) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    if (!hit || !(node.parentElement === hit || node.parentElement.contains(hit) || hit.contains(node.parentElement))) continue;
    texts.push({ r, el: node.parentElement, t: node.textContent.trim().slice(0, 30) });
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
    const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 3 && h > 3) faults.push(`overlapping text: "${a.t}" / "${b.t}"`);
  }
  const api = window.__forme?.stage;
  const canvas = document.querySelector("[data-testid=stage] canvas")?.getBoundingClientRect();
  if (api && canvas) {
    const b = api.screenBounds().mannequin;
    if (!b) faults.push("no mannequin on the stage");
    else {
      if (b.y < 0) faults.push(`head cut off by ${Math.round(-b.y)}px`);
      if (b.y + b.height > innerHeight) faults.push(`shoes cut off by ${Math.round(b.y + b.height - innerHeight)}px`);
      if (b.x < 0 || b.x + b.width > innerWidth) faults.push(`mannequin cut off at the side: ${Math.round(b.x)} to ${Math.round(b.x + b.width)}`);
      // Interface text or panels on top of the head or the shoes.
      for (const [part, y] of [["head", b.y + b.height * 0.04], ["shoes", b.y + b.height * 0.97]]) {
        const hit = document.elementFromPoint(b.x + b.width / 2, y);
        if (hit && !hit.closest("[data-testid=stage]") && hit.closest("nav,header,section,aside,[role=toolbar],[role=dialog],button,a")) faults.push(`${part} covered by ${id(hit)} "${hit.textContent?.trim().slice(0, 30)}"`);
      }
      faults.push(`info: mannequin ${Math.round((b.height / canvas.height) * 100)}% of the canvas height`);
    }
  } else if (canvas) faults.push("stage present but window.__forme.stage is missing: cropping not checked");
  return faults;
}

const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const deadline = Date.now() + 100_000;
let done = 0;
try {
  for (const [name, size] of todo) {
    if (Date.now() > deadline) break;
    const [width, height] = size.split("x").map(Number);
    const phone = width < 768;
    const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
    const page = await context.newPage();
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(`console: ${m.text().slice(0, 200)}`));
    page.on("pageerror", (e) => errors.push(`exception: ${e.message.slice(0, 200)}`));
    page.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
    const spec = SCREENS[name];
    let faults = [];
    try {
      const res = await page.goto(base + spec.path, { waitUntil: "load", timeout: 45_000 });
      if (res && res.status() >= 400) faults.push(`page status ${res.status()}`);
      if (spec.stage) await page.locator('[data-testid=stage][data-ready="true"]').waitFor({ timeout: 40_000 });
      for (const testid of spec.click ?? []) await page.getByTestId(testid).click({ timeout: 8_000 });
      await page.waitForTimeout(1500);
      faults.push(...(await page.evaluate(audit)));
    } catch (e) { faults.push(`capture: ${String(e.message).split("\n")[0]}`); }
    await page.screenshot({ path: join(out, `${name}-${size}.png`) }).catch((e) => faults.push(`screenshot: ${e.message.split("\n")[0]}`));
    faults = [...faults, ...new Set(errors)];
    report[`${name}-${size}`] = faults;
    writeFileSync(reportFile, JSON.stringify(report, null, 1));
    console.log(`${faults.some((f) => !f.startsWith("info")) ? "FAULT" : "ok   "} ${name}-${size}${faults.map((f) => `\n        ${f}`).join("")}`);
    done++;
    await context.close();
  }
} finally { await browser.close(); }
console.log(`${done} of ${todo.length} captured${done < todo.length ? "; run again with --resume" : ""}`);
