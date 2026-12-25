/** The shop routes as a visitor reaches them, and pages written to stop the server. No request leaves this machine. */
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";

const asked = vi.hoisted(() => [] as string[]);
vi.mock("node:https", () => ({ request: (url: URL) => { asked.push(url.href); throw new Error("No network in tests."); } }));
vi.mock("@/server/db", () => ({ systemTx: async () => { throw new Error("no database"); } }));
import { GET } from "@/app/api/shop/image/route";
import { POST } from "@/app/api/shop/link/route";
import type { Hop } from "@/server/security";
import { signPath } from "@/server/security";
import { lookUpProduct } from "@/server/shop";
import { readLink } from "@/server/shop/links";
import { readProduct } from "@/server/shop/page";
import { fetchPicture, openPictureSrc, pictureSrc } from "@/server/shop/pictures";
import { rulesFor } from "@/server/shop/robots";

vi.spyOn(console, "error").mockImplementation(() => undefined);
afterEach(() => { asked.length = 0; });
const picture = (src: string) => GET(new Request(`https://forme.test${src}`), undefined);
const link = (text: string, headers: Record<string, string> = {}) =>
  POST(new Request("https://forme.test/api/shop/link", { method: "POST", headers: { host: "forme.test", origin: "https://forme.test", "content-type": "application/json", ...headers }, body: JSON.stringify({ text }) }), undefined);

describe("the picture route is not an open proxy", () => {
  const good = pictureSrc("https://cdn.ph/a.jpg", "https://shop.ph/")!, q = (change: (p: URLSearchParams) => void) => { const u = new URL(good, "https://forme.test"); change(u.searchParams); return u.pathname + u.search; };
  it.each([
    ["no signature", "/api/shop/image?u=https%3A%2F%2Fcdn.ph%2Fa.jpg&exp=9999999999"],
    ["another address", q((p) => p.set("u", "https://cdn.ph/b.jpg"))],
    ["a later end", q((p) => p.set("exp", "9999999999"))],
    ["a media signature", q((p) => p.set("sig", new URL(signPath("/api/media/a.webp", 60), "https://forme.test").searchParams.get("sig")!))],
    ["an address hidden behind a second one", q((p) => { const u = p.get("u")!; p.delete("u"); p.append("u", "https://evil.ph/"); p.append("u", u); })],
    ["nothing", "/api/shop/image"],
  ])("refuses %s without asking anyone", async (_, src) => { expect((await picture(src)).status).toBe(403); expect(asked).toEqual([]); });
  it("asks only for the signed address", async () => { expect((await picture(good)).status).toBe(502); expect(asked).toEqual(["https://cdn.ph/a.jpg"]); });
  it("never signs an address inside", () => {
    for (const a of ["https://127.0.0.1/a", "https://[::1]/a", "https://db.internal/a", "file:///etc/passwd", "https://u:p@cdn.ph/a", "//localhost/a", `https://cdn.ph/${"a".repeat(3000)}`]) expect(pictureSrc(a, "https://shop.ph/"), a).toBeNull();
    expect(() => openPictureSrc(new URLSearchParams({ u: "https://cdn.ph/a.jpg", exp: "1e10", sig: "" }))).toThrow();
  });
  it("does not let a picture lead inside", async () => {
    const hop: Hop = async (url) => { asked.push(url.href); return { status: 302, location: "https://169.254.169.254/", contentType: "", bytes: Buffer.alloc(0) }; };
    await expect(fetchPicture("https://cdn.ph/a.jpg", { hop })).rejects.toMatchObject({ code: "blocked_url" });
    expect(asked).toHaveLength(1);
  });
  it("refuses other formats and a picture that unpacks to 81 megapixels", async () => {
    const of = (bytes: Buffer): Hop => async () => ({ status: 200, contentType: "image/png", bytes });
    const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: "#fff" } }).png().toBuffer();
    await expect(fetchPicture("https://cdn.ph/a.png", { hop: of(bomb) })).rejects.toMatchObject({ status: 422 });
    for (const b of ["GIF89a", "%PDF-1.7", "<svg/>", "\0\0\0\x18ftypheic"]) await expect(fetchPicture("https://cdn.ph/a.png", { hop: of(Buffer.from(b, "latin1")) })).rejects.toMatchObject({ status: 415 });
  });
});

describe("the link route", () => {
  it("answers only this site's own pages", async () => {
    expect((await link("https://shop.ph/a", { origin: "https://evil.test" })).status).toBe(403);
    expect((await link("https://shop.ph/a", { "content-type": "text/plain" })).status).toBe(415);
    expect(asked).toEqual([]);
  });
  it("counts, whatever forwarding header a visitor types", async () => {
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) seen.push((await link("no address", { "x-forwarded-for": `1.2.3.${i}`, "x-real-ip": `1.2.3.${i}`, "x-vercel-forwarded-for": `1.2.3.${i}` })).status);
    expect(seen).toContain(429);
  });
});

describe("pages written to stop the server", () => {
  const quick = (run: () => unknown) => { const t = performance.now(); run(); expect(performance.now() - t).toBeLessThan(1000); };
  it("reads robots.txt in a straight line", () => {
    quick(() => rulesFor(`User-agent: *\nDisallow: x${" ".repeat(60_000)}y`));
    quick(() => rulesFor(`${Array.from({ length: 6000 }, (_, i) => `user-agent:${i}`).join("\n")}\n${"allow:/\n".repeat(3000)}`));
  });
  it("reads a page in a straight line", () => {
    quick(() => readProduct("<script type=application/ld+json>".repeat(30_000)));
    quick(() => readProduct("<meta ".repeat(300_000)));
  });
  it("survives deep nesting", () => {
    expect(() => readProduct(`<script type="application/ld+json">{"@type":"Product","name":"x","offers":${'{"offers":'.repeat(20_000)}1${"}".repeat(20_000)}}</script>`)).not.toThrow();
  });
});

describe("who is asked", () => {
  it("does not take an invented address for a shop", () => {
    for (const u of ["https://s.shopee.evil.com/x", "https://c.lazada.evil.com/x"]) expect(readLink(u)!.shop.id, u).toBe("other");
  });
  it("counts every site it asks, also when robots.txt points elsewhere", async () => {
    const counted: string[] = [], hosts: string[] = [];
    const hop: Hop = async (url) => {
      hosts.push(url.hostname);
      return url.pathname === "/robots.txt" && url.hostname === "a.ph" ? { status: 302, location: "https://victim.ph/costly", contentType: "", bytes: Buffer.alloc(0) } : { status: 404, contentType: "", bytes: Buffer.alloc(0) };
    };
    await lookUpProduct("https://a.ph/x", { hop, count: async (h) => { counted.push(h); } });
    for (const h of hosts) expect(counted).toContain(h);
  });
});
