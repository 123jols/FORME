import Anthropic from "@anthropic-ai/sdk";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeItem } from "@/lib/outfit";
import { byId, own } from "../../../tests/unit/fixtures";
import { accept, prepare, stylistInput } from "../stylist/exchange";
import { analyzeWithClaude, answerSchema, toDetected } from "./analyze";
import { askClaude, claudeStatus, translate, type AskClaude } from "./claude";

const garments = Object.values(byId), closet = [own("Private name", "linen", { notes: "secret", pricePHP: 900 })];
beforeEach(() => vi.stubEnv("ANTHROPIC_API_KEY", ""));
afterEach(() => vi.unstubAllEnvs());

describe("without a key", () => {
  it("says so and calls nobody", async () => {
    expect(claudeStatus()).toEqual({ available: false, reason: expect.stringMatching(/No AI service/) });
    await expect(askClaude({ system: "", content: "x", schema: answerSchema, effort: "low", timeoutMs: 1000 })).rejects.toMatchObject({ status: 503 });
  });
});
describe("provider failures become plain sentences", () => {
  const headers = new Headers();
  it.each([
    [new Anthropic.AuthenticationError(401, {}, "bad", headers), 503, "bad_key"], [new Anthropic.RateLimitError(429, {}, "slow", headers), 503, "busy"], [new Anthropic.InternalServerError(500, {}, "x", headers), 502, "unreachable"],
    [new Anthropic.APIConnectionTimeoutError(), 504, "timeout"], [new Anthropic.APIUserAbortError(), 499, "cancelled"], [new SyntaxError("cut off"), 502, "bad_answer"],
  ])("%s", (e, status, code) => expect(translate(e)).toMatchObject({ status, code }));
});

const garment = { person: 0, slot: "top" as const, type: "T-shirt", hex: "#F0F0F0", secondaryHex: null, material: null, pattern: null, fit: null, length: null, layer: 1, details: [], confidence: 0.9, box: [10, 20, 60, 120] };
describe("photo answers", () => {
  it("turns pixels into shares and drops nonsense", () => {
    const [g, ...more] = toDetected({ garments: [garment, { ...garment, hex: "white" }, { ...garment, type: " " }] }, 100, 200);
    expect(more).toEqual([]);
    expect(g).toMatchObject({ color: "white", box: [0.1, 0.1, 0.5, 0.5] });
    expect(g.material).toBeUndefined();
  });
  it("sends the picture and its size", async () => {
    const photo = await sharp({ create: { width: 2800, height: 1400, channels: 3, background: "#888" } }).webp().toBuffer();
    let said = "";
    const ask: AskClaude = async (o) => { said = JSON.stringify(o.content).slice(-120); return o.schema.parse({ garments: [garment] }); };
    expect(await analyzeWithClaude(photo, undefined, ask)).toHaveLength(1);
    expect(said).toContain("1400 x 700");
  });
});

describe("stylist exchange", () => {
  const current = [{ ...makeItem(byId.jeans), locked: true }, makeItem(byId.tee), makeItem(byId.sneakers)];
  const x = prepare({ text: "dinner", current, garments, closet, budget: null, weather: null });
  const ref = (id: string, owned = false) => [...x.refs].find(([, c]) => c.garment.id === id && c.owned === owned)?.[0] ?? "";
  it("sends clothes, not private details", () => {
    expect(stylistInput.safeParse(x.payload).success).toBe(true);
    expect(JSON.stringify(x.payload)).not.toMatch(/Private name|secret|900/);
  });
  it("keeps locks, drops invented pieces and remarks about bodies", () => {
    const r = accept({ note: null, outfits: [{ name: "One", pieces: [{ ref: ref("linen", true), fit: "relaxed" }, { ref: ref("trousers"), fit: "regular" }, { ref: "p999", fit: "regular" }, { ref: ref("loafers"), fit: "regular" }], reasons: ["Flatters your figure.", "Linen stays cool."] }] }, x, current, garments);
    expect(r.suggestions[0].items.map((i) => i.garmentId).sort()).toEqual(["jeans", "linen", "loafers"]);
    expect(r.suggestions[0]).toMatchObject({ why: ["Linen stays cool."], owned: 1 });
  });
  it("refuses outfits over budget or without trousers", () => {
    const tight = prepare({ text: "dinner", current: [], garments, closet: [], budget: 1000, weather: null }), at = (id: string) => [...tight.refs].find(([, c]) => c.garment.id === id)?.[0] ?? "";
    const outfit = (ids: string[]) => ({ name: "", reasons: [], pieces: ids.map((id) => ({ ref: at(id), fit: "regular" })) });
    expect(accept({ note: null, outfits: [outfit(["tee", "jeans", "sneakers"]), outfit(["tee"])] }, tight, [], garments).suggestions).toEqual([]);
  });
});
