// node scripts/heavy.mjs gpu -- node tests/backend/browser/share.mjs
// Share to FORME, posted the way Android does it: a form with files, sent as a page load.
import sharp from "sharp";
import { check, go, open, shot, walk } from "./kit.mjs";

const picture = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#334455" } }).png().toBuffer();
async function share(page, text, files = []) {
  await page.evaluate((t) => {
    document.getElementById("test-share")?.remove();
    const f = Object.assign(document.createElement("form"), { id: "test-share", method: "post", action: "/share", enctype: "multipart/form-data" });
    f.append(Object.assign(document.createElement("input"), { name: "text", value: t }), Object.assign(document.createElement("input"), { name: "files", type: "file", multiple: true }));
    document.body.append(f);
  }, text);
  if (files.length) await page.locator("#test-share [name=files]").setInputFiles(files);
  const to = page.waitForURL(/shared=/, { waitUntil: "commit" });
  await page.evaluate(() => document.getElementById("test-share").submit());
  await to;
}
await walk(async () => {
  const page = await open("390x844");
  await go(page, "/import");
  await share(page, "https://pin.it/abc123");
  check("without the worker nothing is kept", page.url().endsWith("/shop?shared=missed"), page.url());

  await go(page, "/import");
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })); });
  const posts = [];
  page.context().on("request", (r) => { if (r.method() === "POST" && new URL(r.url()).pathname === "/share" && r.serviceWorker()) posts.push(r.url()); });
  await share(page, "Look at this https://pin.it/abc123");
  await page.getByTestId("import-pin").waitFor();
  check("a pin waits in the field", (await page.getByTestId("import-pin").inputValue()) === "https://pin.it/abc123");
  await page.waitForFunction(() => !location.search.includes("shared"));
  check("the copy is gone after reading", !(await page.evaluate(() => caches.has("forme-share"))));
  await shot(page, "share-pin-390");

  await go(page, "/import");
  await share(page, "Boxy Tee https://shopee.ph/Boxy-Tee-i.1.2", [{ name: "a.png", mimeType: "image/png", buffer: picture }, { name: "b.svg", mimeType: "image/svg+xml", buffer: Buffer.from("<svg/>") }]);
  check("a product goes to the shop import", new URL(page.url()).pathname === "/shop", page.url());
  // The shop page reads it at once when it exists, so what was laid ready is only seen while it does not.
  const left = await page.evaluate(async () => { const c = await caches.open("forme-share"); return (await c.match("/share/list"))?.json() ?? null; });
  console.log(`      laid ready: ${JSON.stringify(left)}`);
  check("nothing was sent on by the worker", posts.length === 0, String(posts));
});
