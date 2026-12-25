/** The link reader against a hostile web server on this computer. Nothing here leaves the machine. */
import { once } from "node:events";
import http from "node:http";
import net, { type AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const target = vi.hoisted(() => ({ port: 0 }));
// The real client code runs, but every https request goes to the test server, without TLS.
vi.mock("node:https", async () => {
  const { request } = await import("node:http");
  return { request: (url: URL, o: object, answer: (r: http.IncomingMessage) => void) => request({ ...o, lookup: undefined, host: "127.0.0.1", port: target.port, path: url.pathname + url.search }, answer) };
});
import { checkUrl, HttpError, isPublicAddress, safeFetch, safeHop } from "@/server/security";
import { guardedLookup } from "@/server/security/safe-fetch";

const sent: http.IncomingHttpHeaders[] = [];
let closed = 0;
const server = http.createServer((q, r) => {
  sent.push(q.headers);
  r.on("close", () => { closed++; });
  const path = q.url ?? "";
  if (path === "/endless") { r.writeHead(200); const push = () => { while (r.write(Buffer.alloc(65_536))); }; r.on("drain", push); push(); return; }
  if (path === "/drip") { r.writeHead(200); const t = setInterval(() => r.write("x"), 20); r.on("close", () => clearInterval(t)); return; }
  if (path === "/silent") return;
  if (path === "/gzip") { r.writeHead(200, { "content-encoding": "gzip" }); r.end(gzipSync(Buffer.alloc(5_000_000))); return; }
  if (path === "/lies") { r.writeHead(200, { "content-length": "999999" }); r.write("short"); setTimeout(() => r.destroy(), 20); return; }
  if (path === "/headers") { r.writeHead(200, { "x-long": "a".repeat(200_000) }); r.end(); return; }
  if (path === "/redirect-body") { r.writeHead(302, { location: "/ok" }); const push = () => { while (r.write(Buffer.alloc(65_536))); }; r.on("drain", push); push(); return; }
  if (path === "/loop") { r.writeHead(302, { location: "/loop" }); r.end(); return; }
  r.end("ok");
});
// What http.createServer cannot say: switching protocols, and endless notes before the answer.
const raw = net.createServer((s) => {
  s.on("error", () => {});
  s.once("data", (d) => {
    if (String(d).startsWith("GET /upgrade")) s.write("HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: x\r\n\r\n");
    else if (String(d).startsWith("GET /hints")) { const t = setInterval(() => s.write("HTTP/1.1 103 Early Hints\r\n\r\n"), 5); s.on("close", () => clearInterval(t)); }
    else s.end("not http at all\r\n\r\n");
  });
});
const portOf = (s: net.Server) => (s.address() as AddressInfo).port;
beforeAll(async () => { for (const s of [server, raw]) { s.listen(0, "127.0.0.1"); await once(s, "listening"); } });
afterAll(() => { server.closeAllConnections(); server.close(); raw.close(); });

const ask = async (path: string, o: { maxBytes?: number; timeoutMs?: number } = {}, at: net.Server = server) => {
  target.port = portOf(at);
  try { return (await safeFetch(`https://shop.ph${path}`, { hosts: "any-public", maxBytes: 100_000, timeoutMs: 400, ...o })).status; } catch (e) { return e instanceof HttpError ? e.code : e; }
};

describe("a hostile site", () => {
  it.each([
    ["/ok", 200], ["/endless", "too_large"], ["/drip", "timeout"], ["/silent", "timeout"], ["/gzip", "unreachable"],
    ["/lies", "unreachable"], ["/headers", "unreachable"], ["/redirect-body", 200], ["/loop", "blocked_url"],
  ])("%s ends in %s", async (path, want) => { expect(await ask(path)).toBe(want); });
  it.each([["/upgrade"], ["/hints"], ["/garbage"]])("%s cannot leave the request hanging", async (path) => {
    expect(["unreachable", "timeout"]).toContain(await Promise.race([ask(path, {}, raw), new Promise((r) => setTimeout(r, 2500, "hangs"))]));
  });
  it("closes the connection when it stops reading", async () => {
    const before = closed;
    await ask("/endless");
    await vi.waitFor(() => expect(closed).toBeGreaterThan(before));
  });
  it("sends no cookies, credentials or address of this site", async () => {
    sent.length = 0;
    await ask("/ok");
    expect(Object.keys(sent[0]).sort()).toEqual(["accept", "accept-encoding", "connection", "host", "user-agent"]);
  });
  it("stops one hop when the visitor leaves", async () => {
    target.port = portOf(server);
    await expect(safeHop("https://shop.ph/silent", { hosts: "any-public", signal: AbortSignal.timeout(30) })).rejects.toBeInstanceOf(HttpError);
  });
});

describe("pasted addresses", () => {
  it.each([
    "https://localhost/", "https://localhost./", "https://shop.ph./", "https://intranet/", "https://printer.local/", "https://metadata.google.internal/", "https://db.corp/", "https://1.0.0.127.in-addr.arpa/",
    "https://127.0.0.1/", "https://127.1/", "https://017700000001/", "https://0x7f000001/", "https://2130706433/", "https://①②⑦.⓪.⓪.①/", "https://[::1]/", "https://[::ffff:127.0.0.1]/", "https://[::ffff:7f00:1]/", "https://[64:ff9b::7f00:1]/",
    "https://8.8.8.8/", "https://[2606:4700::1111]/", "https://shop.ph:8443/", "https://a:b@shop.ph/", "http://shop.ph/", "ftp://shop.ph/", "https://shop.1/",
  ])("refuses %s", (u) => { expect(() => checkUrl(u, "any-public")).toThrow(HttpError); });
  it("takes public names, also in other scripts", () => {
    for (const u of ["https://shop.ph/a", "https://shop.ph:443/a", "https://bücher.de/", "https://a.b.co.uk/"]) expect(checkUrl(u, "any-public").protocol, u).toBe("https:");
  });
  it("knows private addresses in every IPv6 form", () => {
    for (const a of ["::ffff:10.0.0.1", "::ffff:0a00:0001", "::10.0.0.1", "64:ff9b::a00:1", "64:ff9b:1::a00:1", "2002:a00:1::", "2001:0:a00:1::", "100::1", "fec0::1", "fe80::1%eth0", "3fff::1", "2001:20::1", "5f00::1"]) expect(isPublicAddress(a), a).toBe(false);
  });
  it("asks for the address once, so a second DNS answer cannot change the target", async () => {
    // Node itself, with our lookup: whatever the lookup hands over is what the socket connects to.
    let answers = 0;
    const seen: string[] = [], lookup = guardedLookup(async () => (answers++ ? [{ address: "127.0.0.1", family: 4 }] : [{ address: "192.0.2.1", family: 4 }]));
    const error = await new Promise((done) => {
      const s = net.connect({ host: "rebind.ph", port: portOf(server), lookup }); s.on("lookup", (_e, a) => seen.push(a)); s.on("connect", () => done("connected")); s.on("error", done);
    });
    expect(error).toMatchObject({ code: "blocked_url" });
    expect(answers).toBe(1);
  });
});
