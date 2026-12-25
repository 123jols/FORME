import { describe, expect, it } from "vitest";
import { readAmount, shopHref, sourceNotes } from "./words";

describe("shop words", () => {
  it("reads typed prices and refuses the rest", () => {
    expect(readAmount("₱1,299.50")).toBe(1299.5);
    expect(readAmount("0")).toBe(0);
    expect(readAmount("free")).toBeNull();
    expect(readAmount("1.2.3")).toBeNull();
  });
  it("only opens secure web addresses", () => {
    expect(shopHref("https://shop.example/p/1")).toBe("https://shop.example/p/1");
    expect(shopHref("javascript:alert(1)")).toBeNull();
    expect(shopHref("http://shop.example")).toBeNull();
    expect(shopHref(undefined)).toBeNull();
  });
  it("leaves the person's own entries without a note", () => expect(sourceNotes({ name: "you", brand: "shop" })).toEqual({ brand: "From the shop" }));
});
