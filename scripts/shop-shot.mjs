// node scripts/heavy.mjs gpu -- node scripts/shop-shot.mjs <outDir> <path,path> [WxH,WxH]   Pictures of the shop screens.
import { chromium } from "@playwright/test";
import { join } from "node:path";
const [out, paths, sizes = "1440x900,390x844"] = process.argv.slice(2);
const browser = await chromium.launch();
for (const size of sizes.split(",")) {
  const [width, height] = size.split("x").map(Number), page = await browser.newPage({ viewport: { width, height } });
  page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 300)));
  for (const p of paths.split(",")) {
    await page.goto(`http://localhost:3000${p}`, { timeout: 90_000 }).catch((e) => console.log(p, e.message.slice(0, 200)));
    await page.waitForTimeout(2500);
    await page.screenshot({ path: join(out, `${p.replace(/\W+/g, "-").slice(1)}-${width}.png`) });
  }
  await page.close();
}
await browser.close();
