// node scripts/heavy.mjs gpu -- node tests/security/browser-probe.mjs [/ /lookbook ...]
// Opens pages in a real browser and reports CSP violations, console errors, load weight, GPU work and frame times as JSON.
// SIZE=1440x900 DPR=1 THROTTLE=1 (CPU slowdown). WARDROBE=1, LOOKS=1 and TOUR=4 add the rail, Look Rotation and rounds through the navigation. It counts WebGL calls itself, so the app needs no debug code.
import { chromium } from "@playwright/test";

const base = process.env.FORME_URL ?? "http://localhost:3000";
const [width, height] = (process.env.SIZE ?? "1440x900").split("x").map(Number);
// Git Bash rewrites "/" into a Windows path, so names without the slash work too: "home lookbook".
const paths = process.argv.slice(2).map((a) => (a === "home" ? "/" : `/${a.replace(/^\//, "")}`));

/** Runs in the page before anything else. */
function instrument() {
  const gl = { draws: 0, triangles: 0, programs: 0, bufferBytes: 0, textures: 0 };
  const csp = [], long = [];
  window.__probe = { gl, csp, long };
  document.addEventListener("securitypolicyviolation", (e) => csp.push(`${e.effectiveDirective} blocked ${e.blockedURI} at ${e.sourceFile}:${e.lineNumber}`));
  new PerformanceObserver((l) => long.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ type: "longtask", buffered: true });
  const P = WebGL2RenderingContext.prototype;
  const wrap = (name, before) => { const f = P[name]; P[name] = function (...a) { before(a); return f.apply(this, a); }; };
  const after = (name, then) => { const f = P[name]; P[name] = function (...a) { const r = f.apply(this, a); then(r); return r; }; };
  const tris = (mode, n) => { gl.draws++; if (mode === 4) gl.triangles += n / 3; };
  wrap("drawElements", ([mode, n]) => tris(mode, n));
  wrap("drawArrays", ([mode, , n]) => tris(mode, n));
  wrap("drawElementsInstanced", ([mode, n, , , k]) => tris(mode, n * k));
  wrap("drawArraysInstanced", ([mode, , n, k]) => tris(mode, n * k));
  wrap("linkProgram", () => { gl.programs++; });
  const size = new WeakMap(), bound = {};
  wrap("bindBuffer", ([t, b]) => { bound[t] = b; });
  wrap("bufferData", ([t, d]) => {
    const b = bound[t]; if (!b) return;
    const n = typeof d === "number" ? d : d?.byteLength ?? 0;
    gl.bufferBytes += n - (size.get(b) ?? 0); size.set(b, n);
  });
  wrap("deleteBuffer", ([b]) => { if (b) { gl.bufferBytes -= size.get(b) ?? 0; size.delete(b); } });
  after("createTexture", () => { gl.textures++; });
  wrap("deleteTexture", ([t]) => { if (t) gl.textures--; });
}

/** Frame intervals and GL work while `act` runs. In development a saved file can reload the page, which spoils the sample. */
async function sample(page, act) {
  await page.evaluate(() => {
    const s = { at: [], gl: { ...window.__probe.gl }, long: window.__probe.long.length, on: true };
    window.__sample = s;
    const tick = (t) => { s.at.push(t); if (s.on) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await act();
  return page.evaluate(() => {
    if (!window.__sample) return { invalid: "the page reloaded while it was measured" };
    const s = window.__sample, now = window.__probe.gl; s.on = false;
    const gaps = s.at.slice(1).map((t, i) => t - s.at[i]).sort((a, b) => a - b), q = (p) => +(gaps[Math.floor(p * (gaps.length - 1))] ?? 0).toFixed(1);
    const n = Math.max(1, gaps.length);
    return {
      frames: gaps.length, medianMs: q(0.5), p95Ms: q(0.95), worstMs: q(1), over20ms: gaps.filter((g) => g > 20).length,
      drawsPerFrame: Math.round((now.draws - s.gl.draws) / n), trianglesPerFrame: Math.round((now.triangles - s.gl.triangles) / n),
      longTasks: window.__probe.long.slice(s.long),
    };
  });
}

/** Where the processor time goes while `act` runs: the functions with the most time of their own. */
async function profiled(cdp, act) {
  await cdp.send("Profiler.enable"); await cdp.send("Profiler.setSamplingInterval", { interval: 500 }); await cdp.send("Profiler.start");
  const result = await act(), { profile } = await cdp.send("Profiler.stop"), own = new Map(), name = new Map();
  for (const n of profile.nodes) name.set(n.id, `${n.callFrame.functionName || "(anonymous)"} ${n.callFrame.url.split("/").pop().slice(0, 40)}:${n.callFrame.lineNumber + 1}:${n.callFrame.columnNumber}`);
  profile.samples.forEach((id, i) => own.set(name.get(id), (own.get(name.get(id)) ?? 0) + profile.timeDeltas[i] / 1000));
  return { ...result, cpuMs: Object.fromEntries([...own].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => [k, Math.round(v)])) };
}

const held = async (page, cdp) => {
  await cdp.send("HeapProfiler.collectGarbage");
  const { bufferBytes, textures } = await page.evaluate(() => window.__probe.gl);
  return { heapMB: +((await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6).toFixed(1), bufferMB: +(bufferBytes / 1e6).toFixed(2), textures };
};
/** Drags left and right across a box, slowly enough for real frames. */
const swing = (page, b) => async () => {
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  for (let i = 0; i < 160; i++) { await page.mouse.move(x + Math.sin(i / 14) * b.width * 0.3, y); await page.waitForTimeout(12); }
  await page.mouse.up();
};

/** The rail: standing still, dragged, and what stays in memory after 30 changes of the garment in front. */
async function wardrobe(page, cdp) {
  await page.getByRole("navigation").getByRole("link", { name: "Wardrobe", exact: true }).first().click({ timeout: 10_000 });
  await page.waitForTimeout(8000);
  const r = { slots: {} };
  r.idle = await sample(page, () => page.waitForTimeout(2000));
  const b = await page.locator("[data-testid=stage]").boundingBox();
  r.dragging = await sample(page, swing(page, { x: b.x + b.width * 0.55, y: b.y + b.height * 0.3, width: b.width * 0.4, height: b.height * 0.3 }));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(".png", "-wardrobe.png") });
  const kinds = await page.locator('[data-testid^="slot-"]').evaluateAll((l) => l.map((e) => e.dataset.testid));
  r.kinds = kinds.length; r.memory = [];
  for (let i = 0; i < 30; i++) {
    await page.getByTestId(kinds[i % kinds.length]).first().click({ timeout: 5000 });
    await page.waitForTimeout(700);
    if (i % 10 === 9) r.memory.push(await held(page, cdp));
  }
  await page.goBack(); await page.waitForTimeout(1000);
  return r;
}

/** Look Rotation: standing still, dragged, and memory after opening and closing it five times. */
async function looks(page, cdp) {
  const r = { memory: [] };
  for (let i = 0; i < 5; i++) {
    await page.goto(`${base}/?looks=all`, { waitUntil: "load" });
    const stage = page.getByTestId("rotation-stage");
    await stage.waitFor({ timeout: 20_000 }); await page.waitForTimeout(i ? 4000 : 12_000);
    if (!i) {
      r.idle = await sample(page, () => page.waitForTimeout(2000));
      r.dragging = await sample(page, swing(page, await stage.boundingBox()));
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace(".png", "-looks.png") });
      await page.waitForTimeout(3000);
    }
    r.memory.push(await held(page, cdp));
  }
  return r;
}

/** Walks through the main navigation TOUR times and reports what stays in memory after each round. */
async function tour(page, cdp) {
  const rounds = [];
  // A full page load empties memory, so rounds with one say nothing about leaks.
  let loads = 0; page.on("load", () => { loads++; });
  for (let i = 0; i < Number(process.env.TOUR); i++) {
    for (const name of ["Wardrobe", "Lookbook", "Profile", "Studio"]) {
      await page.getByRole("navigation").getByRole("link", { name, exact: true }).first().click({ timeout: 10_000 });
      await page.waitForTimeout(1500);
      // The wardrobe covers the navigation.
      if (name === "Wardrobe") { await page.goBack(); await page.waitForTimeout(800); }
    }
    rounds.push({ ...(await held(page, cdp)), loads });
  }
  return rounds;
}

const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const out = {};
try {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.DPR ?? 1) });
  await context.addInitScript(instrument);
  for (const path of paths.length ? paths : ["/"]) {
    const page = await context.newPage(), errors = [], weight = {}, assets = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
    page.on("pageerror", (e) => errors.push(`exception: ${e.message.slice(0, 300)}`));
    const cdp = await context.newCDPSession(page), types = new Map();
    await cdp.send("Network.enable");
    if (process.env.THROTTLE) await cdp.send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.THROTTLE) });
    cdp.on("Network.responseReceived", (e) => types.set(e.requestId, [e.type, e.response.url]));
    cdp.on("Network.loadingFinished", (e) => {
      const [type, url] = types.get(e.requestId) ?? ["Other", ""], asset = url.indexOf("/assets/");
      weight[type] = (weight[type] ?? 0) + e.encodedDataLength;
      if (asset > 0) assets.push(`${url.slice(asset)} ${Math.round(e.encodedDataLength / 1024)} kB`);
    });
    const r = (out[path] = {}), start = Date.now();
    const response = await page.goto(base + path, { waitUntil: "load", timeout: 60_000 });
    r.status = response?.status();
    const stage = page.locator("[data-testid=stage]");
    if (await stage.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
      const ready = await page.locator('[data-testid=stage][data-ready="true"]').waitFor({ timeout: 45_000 }).then(() => true, () => false);
      r.readyMs = ready ? Date.now() - start : null;
      if (ready) {
        r.gpu = await page.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); return g.getParameter(g.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL); });
        r.settling = await sample(page, () => page.waitForTimeout(2500));
        await page.waitForTimeout(6000);
        r.idle = await sample(page, () => page.waitForTimeout(2000));
        const b = await stage.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height * 0.4;
        r.rotating = await sample(page, async () => {
          await page.mouse.move(x, y); await page.mouse.down();
          for (let i = 0; i < 200; i++) { await page.mouse.move(x + Math.sin(i / 12) * 220, y); await page.waitForTimeout(12); }
          await page.mouse.up();
        });
        // The test bench shows a line of figures with ?at=, moved from outside.
        if (path.includes("at=")) r.passing = await sample(page, () => page.evaluate(() => new Promise((done) => {
          const t0 = performance.now(), last = (new URLSearchParams(location.search).get("pose") ?? "").split(",").length - 1;
          const tick = (t) => { const k = (t - t0) / 6000; window.setLook((1 - Math.cos(k * Math.PI * 2)) / 2 * last); if (k < 1) requestAnimationFrame(tick); else { window.setLook(0); done(); } };
          requestAnimationFrame(tick);
        })));
        const wheel = page.locator('[role=slider][data-testid^="measure-"]').first();
        if (await wheel.count()) {
          await wheel.focus();
          await page.waitForTimeout(1500);
          r.measuring = await profiled(cdp, () => sample(page, async () => { for (let i = 0; i < 60; i++) { await wheel.press(i % 40 < 20 ? "ArrowRight" : "ArrowLeft"); await page.waitForTimeout(16); } }));
        }
        if (process.env.WARDROBE) r.wardrobe = await wardrobe(page, cdp).catch((e) => String(e.message).split("\n")[0]);
        if (process.env.LOOKS) r.looks = await looks(page, cdp).catch((e) => String(e.message).split("\n")[0]);
        if (process.env.TOUR) r.tour = await tour(page, cdp).catch((e) => String(e.message).split("\n")[0]);
        if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      }
    }
    r.gl = await page.evaluate(() => window.__probe.gl);
    r.heapMB = Math.round((await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6);
    r.csp = await page.evaluate(() => [...new Set(window.__probe.csp)]);
    r.errors = [...new Set(errors)];
    r.weightKB = Object.fromEntries(Object.entries(weight).map(([k, v]) => [k, Math.round(v / 1024)]));
    r.assets = assets;
    await page.close();
  }
} finally { await browser.close(); }
console.log(JSON.stringify(out, null, 1));
