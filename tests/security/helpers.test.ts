import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  assertSameOrigin, BlockedUrlError, checkUrl, clientIp, errorResponse, guard, HttpError, IMAGE_LIMITS, isCronRequest, isPublicAddress,
  isStorageKey, rateLimit, readImage, readJson, redact, safeFetch, sanitizeImage, sign, signPath, sniffImage, verify, verifySignedPath,
} from "@/server/security";
import { commonHeaders, contentSecurityPolicy } from "@/server/security/headers";
import { countInMemory, type HitCounter } from "@/server/security/rate-limit";
import { guardedLookup, httpsHop, type Hop } from "@/server/security/safe-fetch";

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

const post = (headers: Record<string, string> = {}, body?: BodyInit) =>
  new Request("https://forme.test/api/x", { method: "POST", headers: { host: "forme.test", ...headers }, body });
const own = { origin: "https://forme.test", "sec-fetch-site": "same-origin" };
const status = async (run: () => unknown): Promise<number> => {
  try { await run(); } catch (error) { if (error instanceof HttpError) return error.status; throw error; }
  return 200;
};
const picture = (width = 64, height = 48) => sharp({ create: { width, height, channels: 3, background: "#884422" } });

describe("same origin", () => {
  it("lets reads and this site's own mutations through", () => {
    expect(() => assertSameOrigin(new Request("https://forme.test/api/x"))).not.toThrow();
    expect(() => assertSameOrigin(post(own))).not.toThrow();
  });
  it.each([
    ["another site", { origin: "https://evil.test", "sec-fetch-site": "cross-site" }],
    ["a sibling subdomain", { origin: "https://a.forme.test", "sec-fetch-site": "same-site" }],
    ["another site in an old browser", { origin: "https://evil.test" }],
    ["a lookalike host", { origin: "https://forme.test.evil.test" }],
    ["a sandboxed frame", { origin: "null" }],
    ["no origin at all", {}],
  ])("refuses %s", async (_, headers) => { expect(await status(() => assertSameOrigin(post(headers)))).toBe(403); });
  it("accepts only APP_ORIGIN when it is set", async () => {
    vi.stubEnv("APP_ORIGIN", "https://app.test");
    expect(await status(() => assertSameOrigin(post(own)))).toBe(403);
    expect(await status(() => assertSameOrigin(post({ origin: "https://app.test" })))).toBe(200);
  });
});

describe("client address", () => {
  const from = (headers: Record<string, string>) => clientIp(new Request("https://forme.test", { headers }));
  it("ignores forwarding headers that anyone can type", () => { expect(from({ "x-forwarded-for": "1.2.3.4" })).toBe("unknown"); });
  it("takes the last hop behind a declared proxy", () => {
    vi.stubEnv("TRUST_PROXY", "1");
    expect(from({ "x-forwarded-for": "9.9.9.9, 1.2.3.4" })).toBe("1.2.3.4");
  });
  it("groups IPv6 by /64, however it is written", () => {
    vi.stubEnv("VERCEL", "1");
    expect(from({ "x-vercel-forwarded-for": "2a00:1:2:3::9" })).toBe("2a00:1:2:3::/64");
    expect(from({ "x-vercel-forwarded-for": "2A00:0001:0002:0003:ffff:0:0:1" })).toBe("2a00:1:2:3::/64");
    expect(from({ "x-vercel-forwarded-for": "2a00::1" })).toBe("2a00:0:0:0::/64");
  });
});

describe("rate limit", () => {
  it("stops after the limit, says when to retry, and opens again", async () => {
    const start = 1_000_000;
    let now = start;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const count: HitCounter = async (key, windowSec) => countInMemory(key, windowSec);
    const hit = () => rateLimit("test:one", { limit: 3, windowSec: 60 }, count);
    for (let i = 0; i < 3; i++) await hit();
    now += 20_000;
    const refused = await hit().catch((error: unknown) => error);
    expect(refused).toMatchObject({ status: 429, headers: { "Retry-After": "40" } });
    await expect(rateLimit("test:two", { limit: 3, windowSec: 60 }, count)).resolves.toBeUndefined();
    now = start + 60_000;
    await expect(hit()).resolves.toBeUndefined();
  });
  it("never hands the raw key to storage", async () => {
    const seen: string[] = [];
    await rateLimit("signIn:someone@example.com", { limit: 1, windowSec: 1 }, async (key) => { seen.push(key); return { hits: 1, resetAt: 0 }; });
    expect(seen[0]).not.toContain("someone");
  });
  it("keeps limiting when the database is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const down: HitCounter = () => Promise.reject(new Error("no database"));
    const hit = () => status(() => rateLimit("test:down", { limit: 2, windowSec: 60 }, down));
    expect([await hit(), await hit(), await hit()]).toEqual([200, 200, 429]);
  });
});

describe("signatures", () => {
  it("accepts its own signature and nothing else", () => {
    const mac = sign("value");
    expect(verify("value", mac)).toBe(true);
    expect(verify("value2", mac)).toBe(false);
    expect(verify("value", mac.slice(0, -1))).toBe(false);
    expect(verify("value", "")).toBe(false);
    expect(verify("value", mac, "media")).toBe(false);
  });
  it("refuses to run in production without a proper secret", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_SECRET", "");
    expect(() => sign("x")).toThrow(/not set/);
    vi.stubEnv("APP_SECRET", "short");
    expect(() => sign("x")).toThrow(/32/);
  });
  it("signs a path until it expires", () => {
    const now = Date.now(), url = signPath("/api/media/a/b.webp", 60, now);
    expect(verifySignedPath(url, now)).toBe(true);
    expect(verifySignedPath(`https://forme.test${url}`, now)).toBe(true);
    expect(verifySignedPath(url, now + 61_000)).toBe(false);
    expect(verifySignedPath(url.replace("/a/", "/c/"), now)).toBe(false);
    expect(verifySignedPath(url.replace(/exp=\d+/, "exp=9999999999"), now)).toBe(false);
    expect(verifySignedPath("/api/media/a/b.webp", now)).toBe(false);
  });
  it("never signs for longer than an hour", () => {
    expect(verifySignedPath(signPath("/m", 10 ** 9, 0), 3_601_000)).toBe(false);
  });
  it("keeps storage keys inside the storage folder", () => {
    expect(isStorageKey("3f2a-11/closet/9b1c.webp")).toBe(true);
    for (const key of ["../x", "a/../b", "/etc/passwd", "C:/x", "a\\b", "a//b", ".env", "a/.env", "a%2f..", "a\0b", "a\n", ""]) expect(isStorageKey(key), key).toBe(false);
  });
  it("knows the cron caller", () => {
    const call = (authorization?: string) => isCronRequest(new Request("https://forme.test", { headers: authorization ? { authorization } : {} }));
    vi.stubEnv("CRON_SECRET", "");
    expect(call("Bearer ")).toBe(false);
    vi.stubEnv("CRON_SECRET", "s3cret");
    expect([call("Bearer s3cret"), call("Bearer other"), call()]).toEqual([true, false, false]);
  });
});

describe("pictures", () => {
  it("removes metadata, applies the rotation and limits the size", async () => {
    const input = await picture(3000, 1000).withMetadata({ orientation: 6, exif: { IFD0: { Copyright: "secret-owner" } } }).jpeg().toBuffer();
    expect(input.includes("secret-owner")).toBe(true);
    const clean = await sanitizeImage(input, { declaredType: "image/jpg" });
    const meta = await sharp(clean.bytes).metadata();
    expect([clean.mime, clean.width, clean.height]).toEqual(["image/webp", 683, 2048]);
    expect([meta.exif, meta.icc, meta.xmp, meta.orientation]).toEqual([undefined, undefined, undefined, undefined]);
    expect(Buffer.from(clean.bytes).includes("secret-owner")).toBe(false);
  });
  it("drops anything hidden after the picture", async () => {
    const png = await picture().png().toBuffer();
    const clean = await sanitizeImage(Buffer.concat([png, Buffer.from("<script>alert(1)</script>")]));
    expect(Buffer.from(clean.bytes).includes("script")).toBe(false);
  });
  it.each([
    ["an SVG", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="99" height="99"/>'), undefined],
    ["HTML named as a picture", Buffer.from("<html><script>alert(1)</script>"), "image/png"],
    ["a program", Buffer.concat([Buffer.from("MZ"), Buffer.alloc(99)]), "image/jpeg"],
    ["nothing", Buffer.alloc(0), "image/jpeg"],
  ])("refuses %s", async (_, bytes, declaredType) => {
    expect(sniffImage(bytes)).toBeNull();
    expect(await status(() => sanitizeImage(bytes, { declaredType }))).toBe(415);
  });
  it("refuses a type that does not match the content", async () => {
    const png = await picture().png().toBuffer();
    expect(await status(() => sanitizeImage(png, { declaredType: "image/jpeg" }))).toBe(415);
  });
  it("refuses damaged and tiny pictures", async () => {
    const jpeg = await picture(400, 400).jpeg().toBuffer();
    expect(await status(() => sanitizeImage(jpeg.subarray(0, 300)))).toBe(422);
    expect(await status(async () => sanitizeImage(await picture(4, 4).png().toBuffer()))).toBe(422);
  });
  it("refuses a small file that unpacks to a huge picture", async () => {
    const bomb = await picture(9000, 9000).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.byteLength).toBeLessThan(IMAGE_LIMITS.bytes);
    expect(await status(() => sanitizeImage(bomb))).toBe(422);
  });
  it("reads a form field and stops at the size limit, whatever the header says", async () => {
    const form = new FormData();
    form.set("file", new File([new Uint8Array(await picture().png().toBuffer())], "x.png", { type: "image/png" }));
    expect((await readImage(new Request("https://forme.test", { method: "POST", body: form }))).width).toBe(64);
    expect(await status(() => sanitizeImage(new Uint8Array(IMAGE_LIMITS.bytes + 1)))).toBe(413);
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({ pull(c) { sent += 65_536; c.enqueue(new Uint8Array(65_536)); } });
    const init = { method: "POST", body: endless, duplex: "half", headers: { "content-type": "image/png" } } as RequestInit;
    expect(await status(() => readImage(new Request("https://forme.test", init)))).toBe(413);
    expect(sent).toBeLessThan(IMAGE_LIMITS.bytes + 1024 * 1024);
  });
});

describe("links from people", () => {
  const hosts = ["www.tiktok.com", "vm.tiktok.com", ".tiktokcdn.com"];
  it("accepts the listed hosts", () => {
    expect(checkUrl("https://www.tiktok.com/@a/video/1?x=1", hosts).pathname).toBe("/@a/video/1");
    expect(checkUrl("https://p16.tiktokcdn.com/a.jpg", hosts).hostname).toBe("p16.tiktokcdn.com");
  });
  it.each([
    "http://www.tiktok.com/", "https://www.tiktok.com.evil.test/", "https://evil.test/www.tiktok.com", "https://www.tiktok.com@evil.test/",
    "https://user:pass@www.tiktok.com/", "https://www.tiktok.com:8443/", "https://127.0.0.1/", "https://[::1]/", "https://2130706433/", "https://0x7f.1/",
    "https://localhost/", "https://169.254.169.254/latest/meta-data/", "https://eviltiktokcdn.com/", "file:///etc/passwd", "javascript:alert(1)", "not a link", "",
  ])("refuses %s", (link) => { expect(() => checkUrl(link, hosts)).toThrow(BlockedUrlError); });

  it("tells public from private addresses", () => {
    for (const ip of ["8.8.8.8", "142.250.1.1", "2606:4700::1111"]) expect(isPublicAddress(ip), ip).toBe(true);
    for (const ip of [
      "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255",
      "::", "::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "fe80::1", "fc00::1", "fd12::1", "ff02::1", "2002:7f00:1::", "2001:db8::1", "x", "",
    ]) expect(isPublicAddress(ip), ip).toBe(false);
  });

  it("hands the socket only checked addresses", async () => {
    const ask = (found: { address: string; family: number }[], options: object) => new Promise<unknown>((done) => {
      guardedLookup(async () => found)("h", options, (error, address) => done(error ?? address));
    });
    const good = { address: "8.8.8.8", family: 4 };
    expect(await ask([good], {})).toBe("8.8.8.8");
    expect(await ask([good], { all: true })).toEqual([good]);
    expect(await ask([good, { address: "127.0.0.1", family: 4 }], {})).toBeInstanceOf(BlockedUrlError);
    expect(await ask([], {})).toBeInstanceOf(BlockedUrlError);
  });
  it("does not connect when an allowed name resolves to this machine", async () => {
    const hop = httpsHop(async () => [{ address: "127.0.0.1", family: 4 }]);
    await expect(safeFetch("https://www.tiktok.com/", { hosts }, hop)).rejects.toBeInstanceOf(BlockedUrlError);
  });

  const page = { status: 200, contentType: "text/html", bytes: Buffer.from("ok") };
  const redirect = (location: string) => ({ status: 302, location, contentType: "", bytes: Buffer.alloc(0) });
  it("follows allowed redirects and checks each one", async () => {
    const visited: string[] = [];
    const hop: Hop = async (url) => { visited.push(url.href); return visited.length === 1 ? redirect("https://www.tiktok.com/@a/video/1") : page; };
    expect((await safeFetch("https://vm.tiktok.com/x", { hosts }, hop)).url).toBe("https://www.tiktok.com/@a/video/1");
    for (const to of ["https://evil.test/", "http://www.tiktok.com/", "https://169.254.169.254/", "//evil.test"]) {
      let calls = 0;
      await expect(safeFetch("https://vm.tiktok.com/x", { hosts }, async () => { calls++; return redirect(to); }), to).rejects.toBeInstanceOf(BlockedUrlError);
      expect(calls).toBe(1);
    }
  });
  it("gives up on redirect loops and slow sites", async () => {
    await expect(safeFetch("https://vm.tiktok.com/x", { hosts }, async () => redirect("/x"))).rejects.toThrow(/too many/);
    const slow: Hop = (_, { signal }) => new Promise((_done, fail) => { signal.addEventListener("abort", () => fail(signal.reason)); });
    expect(await status(() => safeFetch("https://vm.tiktok.com/x", { hosts, timeoutMs: 20 }, slow))).toBe(504);
  });
});

describe("errors and bodies", () => {
  it("shows nothing internal and logs nothing personal", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = errorResponse(new Error('duplicate key (email)=(ana@example.com) in "users" at postgres://u:pw@db/x'));
    const text = await response.text();
    expect(response.status).toBe(500);
    expect(text).not.toMatch(/email|users|postgres|ana@/);
    expect(String(log.mock.calls[0])).not.toMatch(/ana@example|:pw@/);
  });
  it("names invalid fields without repeating their values", async () => {
    const parsed = z.object({ weight: z.number() }).safeParse({ weight: "sixty-three" });
    const text = await errorResponse(parsed.error).text();
    expect(text).toContain("weight");
    expect(text).not.toContain("sixty");
  });
  it("masks secrets in log text", () => {
    const text = redact("sk-ant-abcdefghijk eyJhbGciOi.eyJzdWIi.abc /m?exp=1&sig=abcdef C:\\Users\\Ana\\x Authorization: Bearer abc.def Failing row contains (1, 63 kg).");
    expect(text).not.toMatch(/abcdefghijk|eyJ|abcdef|Ana|abc\.def|63 kg/);
  });
  it("accepts only limited, valid JSON", async () => {
    const schema = z.object({ a: z.number() }), json = { "content-type": "application/json" };
    expect(await readJson(post(json, '{"a":1}'), schema)).toEqual({ a: 1 });
    expect(await status(() => readJson(post({ "content-type": "text/plain" }, '{"a":1}'), schema))).toBe(415);
    expect(await status(() => readJson(post(json, "{"), schema))).toBe(400);
    expect(await status(() => readJson(post(json, `{"a":1,"b":"${"x".repeat(200)}"}`), schema, 100))).toBe(413);
  });
  it("guards a route", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const run = vi.fn(() => Response.json({ ok: true }));
    const route = guard({}, run);
    const good = await route(post(own), undefined);
    expect([good.status, good.headers.get("cache-control")]).toEqual([200, "private, no-store"]);
    expect((await route(post({ origin: "https://evil.test" }), undefined)).status).toBe(403);
    expect(run).toHaveBeenCalledTimes(1);
    expect((await guard({}, () => { throw new Error("boom"); })(post(own), undefined)).status).toBe(500);
  });
});

describe("headers", () => {
  const policy = (dev: boolean) => contentSecurityPolicy({ nonce: "abc", dev, secure: !dev, mediaOrigin: "https://x.supabase.co" });
  it("never allows inline scripts or eval in production", () => {
    const scripts = policy(false).split("; ").find((d) => d.startsWith("script-src "));
    expect(scripts).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic' 'wasm-unsafe-eval'");
    expect(policy(false)).toContain("frame-ancestors 'none'");
    expect(policy(false)).not.toMatch(/ \*( |;)|https:( |;)|http:/);
    expect(policy(true)).toContain("'unsafe-eval'");
  });
  it("sends HSTS only over https", () => {
    expect(commonHeaders(true)).toHaveProperty("Strict-Transport-Security");
    expect(commonHeaders(false)).not.toHaveProperty("Strict-Transport-Security");
  });
});

describe("answers made at build time", () => {
  // During a build Next hands over a request whose headers throw; whoever swallows that ends up as a stored file.
  it("lets Next's signal pass before the handler runs", async () => {
    const signal = Object.assign(new Error("dynamic"), { digest: "DYNAMIC_SERVER_USAGE", description: "headers" }), run = vi.fn(() => new Response());
    const building = { method: "GET", get headers(): Headers { throw signal; } } as unknown as Request;
    await expect(guard({}, run)(building, undefined)).rejects.toBe(signal);
    expect(run).not.toHaveBeenCalled();
  });
});
