import { describe, expect, it } from "vitest";
import { AFTER } from "@/server/auth/pages";
import { linkResult } from "./link-result";

const results = Object.values(AFTER).map((to) => new URL(to, "http://here").searchParams.get("link"));
describe("linkResult", () => {
  it("has a sentence for every page a link can lead to, signed in or not", () => {
    for (const link of results) for (const signedIn of [true, false]) expect(linkResult(link, signedIn)?.text, `${link} ${signedIn}`).toMatch(/\.$/);
  });
  it("offers to sign out when the link belongs to another account", () => expect(linkResult("other-account", true)?.step).toBe("sign-out"));
  it("says nothing without a link", () => { expect(linkResult(null, true)).toBeNull(); expect(linkResult("made-up", false)).toBeNull(); });
});
