import { describe, expect, it } from "vitest";
import type { Hop } from "@/server/security/safe-fetch";
import { lookUpTikTok } from "./server";
import { parseTikTok } from "./url";

const ID = "7301234567890123456";
const answer = (status: number, body: unknown, location?: string) => ({ status, contentType: "application/json", bytes: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)), ...(location ? { location } : {}) });

describe("links", () => {
  it.each([
    [`https://www.tiktok.com/@some.one/video/${ID}?is_from_webapp=1`, "post"], [`tiktok.com/@a_b/photo/${ID}`, "post"], [`https://m.tiktok.com/v/${ID}.html`, "post"],
    ["https://vm.tiktok.com/ZMabc1234/", "short"], ["https://vt.tiktok.com/ZSabc1234", "short"], ["https://www.tiktok.com/t/ZTabc1234/", "short"],
  ])("reads %s", (url, kind) => expect(parseTikTok(url)?.kind).toBe(kind));
  it.each([
    "http://www.tiktok.com/@a/video/" + ID, "https://tiktok.com.evil.test/@a/video/" + ID, "https://evil.test/www.tiktok.com/@a/video/" + ID, "https://www.tiktok.com@evil.test/@a/video/" + ID,
    "https://www.tiktok.com:8443/@a/video/" + ID, "https://www.tiktok.com/@a", "javascript:alert(1)", "https://vm.tiktok.com/../x", "", "look at this " + ID,
  ])("refuses %s", (url) => expect(parseTikTok(url)).toBeNull());
});

describe("lookup", () => {
  it("resolves a short link without loading the page, then credits the creator", async () => {
    const asked: string[] = [];
    const hop: Hop = async (url) => {
      asked.push(url.href);
      return url.hostname === "vm.tiktok.com" ? answer(301, "", `https://www.tiktok.com/@maker/video/${ID}?_r=1`) : answer(200, { title: "Fit", author_name: "Maker", author_url: "https://www.tiktok.com/@maker", html: "<script>1</script>" });
    };
    const info = await lookUpTikTok("https://vm.tiktok.com/ZMabc1234/", { hop });
    expect(info).toEqual({ id: ID, url: `https://www.tiktok.com/@maker/video/${ID}`, title: "Fit", creator: "Maker", creatorUrl: "https://www.tiktok.com/@maker" });
    expect(asked).toHaveLength(2);
    expect(asked[1]).toContain("/oembed?url=");
  });
  it("refuses a short link that leaves TikTok", async () => {
    await expect(lookUpTikTok("https://vm.tiktok.com/ZMabc1234/", { hop: async () => answer(302, "", "https://169.254.169.254/latest") })).rejects.toMatchObject({ code: "blocked_url" });
  });
  it("tells private, busy and broken answers apart", async () => {
    const url = `https://www.tiktok.com/@a/video/${ID}`;
    await expect(lookUpTikTok(url, { hop: async () => answer(400, {}) })).rejects.toMatchObject({ code: "not_public" });
    await expect(lookUpTikTok(url, { hop: async () => answer(429, {}) })).rejects.toMatchObject({ code: "busy" });
    await expect(lookUpTikTok(url, { hop: async () => answer(200, "<html>") })).rejects.toMatchObject({ code: "bad_answer" });
    await expect(lookUpTikTok("https://example.com", {})).rejects.toMatchObject({ status: 400 });
  });
  it("does not repeat a made-up profile address", async () => {
    const info = await lookUpTikTok(`https://www.tiktok.com/@a/video/${ID}`, { hop: async () => answer(200, { author_name: "X", author_url: "https://evil.test/" }) });
    expect(info.creatorUrl).toBe("https://www.tiktok.com/@a");
  });
});
