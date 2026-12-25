// node scripts/heavy.mjs gpu -- node tests/visual/closeups.mjs out.png "query" [part ...]
// One contact sheet of enlarged details from /stage-lab. Parts: head, neck, sleeve, waist, hands, hem, shoes, shadow.
import { chromium } from "@playwright/test";
import sharp from "sharp";
const [out, query, ...wanted] = process.argv.slice(2);
// left, top, width, height as shares of the mannequin's box on screen
const PARTS = {
  head: [0.2, -0.02, 0.6, 0.2], neck: [0.15, 0.1, 0.7, 0.2], sleeve: [-0.08, 0.16, 0.5, 0.26], waist: [0.1, 0.38, 0.8, 0.2],
  hands: [-0.08, 0.42, 0.5, 0.16], hem: [0.05, 0.78, 0.9, 0.2], shoes: [0.05, 0.88, 0.9, 0.15], shadow: [-0.9, 0.84, 2.8, 0.2],
};
const parts = wanted.length ? wanted : Object.keys(PARTS), W = 1400, H = 1500, S = 2, CELL = 620;
const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: S });
  page.on("response", (r) => { if (r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname); });
  page.on("pageerror", (e) => console.log("exception", e.message.slice(0, 200)));
  await page.goto(`${process.env.FORME_URL ?? "http://localhost:3000"}/stage-lab?${query}`);
  await page.waitForSelector('[data-ready="true"]', { timeout: 60_000 });
  await page.waitForTimeout(2500);
  const b = await page.evaluate(() => window.stage.screenBounds().mannequin);
  const full = await page.screenshot();
  const cells = await Promise.all(parts.map(async (p) => {
    const [x, y, w, h] = PARTS[p];
    const left = Math.max(0, Math.round((b.x + x * b.width) * S)), top = Math.max(0, Math.round((b.y + y * b.height) * S));
    const width = Math.min(W * S - left, Math.round(w * b.width * S)), height = Math.min(H * S - top, Math.round(h * b.height * S));
    return sharp(full).extract({ left, top, width, height }).resize(CELL, CELL, { fit: "contain", background: "#888" }).png().toBuffer();
  }));
  const cols = Math.min(4, cells.length);
  await sharp({ create: { width: cols * CELL, height: Math.ceil(cells.length / cols) * CELL, channels: 3, background: "#888" } })
    .composite(cells.map((input, i) => ({ input, left: (i % cols) * CELL, top: Math.floor(i / cols) * CELL }))).png().toFile(out);
} finally { await browser.close(); }
