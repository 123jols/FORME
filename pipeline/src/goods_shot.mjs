// node scripts/heavy.mjs gpu -- node pipeline/src/goods_shot.mjs out.png "wear=a,b&pose=neutral" id [id...]  -- isolated product shots of worn pieces in the live studio
import { chromium } from "@playwright/test";
import sharp from "sharp";
const [out, query, ...ids] = process.argv.slice(2);
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await b.newPage({ viewport: { width: 760, height: 1100 } });
page.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 400)));
page.on("console", (m) => { if (m.type() === "error") console.log(m.text().slice(0, 400)); });
if (process.env.SUEDE) await page.route("**/manifest.json*", async (r) => { const m = await (await r.fetch()).json(); for (const g of m.garments) if (process.env.SUEDE.split(",").includes(g.id)) g.fabric = "suede"; await r.fulfill({ json: m }); });
await page.goto(`http://localhost:3000/stage-lab?${query}`);
await page.waitForFunction(() => window.stage, null, { timeout: 60000 });
await page.evaluate(() => window.stage.ready());
await page.waitForTimeout(1500);
const tiles = [await page.screenshot()];
for (const id of ids) {
  const url = await page.evaluate(async (isolate) => {
    const r = await window.stage.capture({ width: 760, height: 1100, transparent: false, isolate });
    const blob = r instanceof Blob ? r : r?.blob ?? r;
    if (typeof blob === "string") return blob;
    return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
  }, id);
  tiles.push(Buffer.from(url.split(",")[1], "base64"));
}
await b.close();
const same = await Promise.all(tiles.map((t) => sharp(t).resize(760, 1100, { fit: "contain", background: "#ddd" }).png().toBuffer()));
await sharp({ create: { width: 760 * same.length, height: 1100, channels: 3, background: "#ddd" } }).composite(same.map((input, i) => ({ input, left: 760 * i, top: 0 }))).png().toFile(out);
