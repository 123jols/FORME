// Pictures of clothes on the mannequin in the real app (`/`), for judging garments. Nothing is saved outside this browser.
// node scripts/heavy.mjs gpu -- node pipeline/shoot.mjs out.png "gid:color:fabric:fit:open=1,break=.8 gid ..." ["next outfit"...]
// layer=4.5 beside the controls wears a top over another top, as the app does it.
// Environment: POSE=relaxed VIEWS=0,90,180 (degrees) CROP=x,y,w,h (shares of the frame) H=900 WEIGHT=.. BASE=http://localhost:3000
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { DEFAULT_PROFILE } from "../src/data/body.ts";
import { DEFAULT_CAMERA, DEFAULT_LIGHTING } from "../src/data/studio.ts";
const LOOKS = {
  "@001": "tee-heavyweight:white:jersey:relaxed wide-denim:light-wash:denim:relaxed:break=.8 leather-jacket-brown:chocolate:leather:oversized:open=.8 retro-sneakers",
  "@33": "wide-denim:washed-charcoal:denim:oversized:break=.8 football-jersey:forest:mesh:oversized crossbody-black",
};
const [out, ...args] = process.argv.slice(2), outfits = args.map((a) => LOOKS[a] ?? a), e = process.env, views = (e.VIEWS ?? "0,90,180").split(",").map(Number), H = +(e.H ?? 900), [cx, cy, cw, ch] = (e.CROP ?? ".2,0,.6,1").split(",").map(Number);
const byId = Object.fromEntries(JSON.parse(readFileSync(join(import.meta.dirname, "../public/assets/garments/manifest.json"), "utf8")).garments.map((g) => [g.id, g]));
const AT = "2026-01-01T00:00:00.000Z", doc = (text) => ({
  outfit: { id: "shoot", number: 1, name: "Shoot", items: text.trim().split(/\s+/).map((t) => {
    const [id, color, fabric, fit, ctl] = t.split(":"), g = byId[id]; if (!g) throw new Error(`${id} is not in the manifest`);
    const ly = /(?:^|,)layer=([\d.]+)/.exec(ctl ?? "")?.[1]; return { ...(ly ? { layer: +ly } : {}), garmentId: id, colorId: color || g.defaultColor, fabric: fabric || g.fabric, fit: fit || g.defaultFit, controls: Object.fromEntries((ctl ?? "").split(",").filter((c) => c && !c.startsWith("layer=")).map((c) => { const [k, v] = c.split("="); return [k, +(v ?? 1)]; })) };
  }), pose: e.POSE ?? "relaxed", appearance: e.APPEARANCE ?? "porcelain", tags: [], occasions: [], createdAt: AT, updatedAt: AT },
  body: DEFAULT_PROFILE, scene: null, lighting: DEFAULT_LIGHTING, camera: DEFAULT_CAMERA, lookId: null, source: null, baseline: "", versions: [],
});
const b = await chromium.launch({ args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] }), shots = [];
try {
  for (const o of outfits) {
    const page = await b.newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    page.on("pageerror", (x) => console.log("pageerror", x.message.slice(0, 300)));
    page.on("console", (m) => { if (m.type() === "error") console.log("error", m.text().slice(0, 300)); });
    await page.addInitScript((d) => localStorage.setItem("forme:pending:studio", JSON.stringify({ v: 1, savedAt: new Date().toISOString(), data: d })), doc(o));
    await page.goto((e.BASE ?? "http://localhost:3000") + "/", { timeout: 90000 });
    await page.waitForSelector('[data-ready="true"]', { timeout: 90000 }); await page.waitForTimeout(1200);
    const worn = await page.evaluate(async () => { await window.__forme.stage.ready(); return Object.keys(window.__forme.stage.screenBounds()); });
    for (const id of o.trim().split(/\s+/).map((t) => t.split(":")[0])) if (!worn.includes(id)) console.log("NOT WORN", id, worn.join());
    for (const v of views) {
      const url = await page.evaluate(async ([yaw, h]) => { const s = await window.__forme.stage.capture({ width: h, height: h, yaw, samples: 4 }); return new Promise((k) => { const r = new FileReader(); r.onload = () => k(r.result); r.readAsDataURL(s); }); }, [(v * Math.PI) / 180, Math.round(H / ch)]);
      const N = Math.round(H / ch); shots.push(await sharp(Buffer.from(url.split(",")[1], "base64")).extract({ left: Math.round(cx * N), top: Math.round(cy * N), width: Math.round(cw * N), height: Math.min(H, N - Math.round(cy * N)) }).png().toBuffer());
    }
    await page.close();
  }
} finally { await b.close(); }
const m = await Promise.all(shots.map((s) => sharp(s).metadata())), per = +(e.ROW ?? shots.length), W = m[0].width, h = m[0].height;
await sharp({ create: { width: W * Math.min(per, shots.length), height: h * Math.ceil(shots.length / per), channels: 3, background: "#888" } }).composite(shots.map((input, i) => ({ input, left: (i % per) * W, top: Math.floor(i / per) * h }))).png().toFile(out);
