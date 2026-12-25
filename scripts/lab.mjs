// node scripts/heavy.mjs gpu -- node scripts/lab.mjs out.png WxH "query" ["query"...]  -- one contact sheet of /stage-lab states
import { chromium } from "@playwright/test";
import sharp from "sharp";
const [out, size, ...queries] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await b.newPage({ viewport: { width, height } });
page.on("console", (m) => { if (["error", "warning"].includes(m.type())) console.log(m.type(), m.text().slice(0, 600)); });
page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 400)));
const shots = [];
for (const q of queries) {
  await page.goto(q.startsWith("/") ? `http://localhost:3000${q}` : `http://localhost:3000/stage-lab?${q}`);
  try { await page.waitForSelector('[data-ready="true"]', { timeout: 60000 }); } catch { console.log("never ready:", q); }
  await page.waitForTimeout(2500);
  shots.push(await page.screenshot());
}
if (process.env.EVAL) console.log(JSON.stringify(await page.evaluate(process.env.EVAL)));
await b.close();
await sharp({ create: { width: width * shots.length, height, channels: 3, background: "#888" } })
  .composite(shots.map((input, i) => ({ input, left: i * width, top: 0 }))).png().toFile(out);
