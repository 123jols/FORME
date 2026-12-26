import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import type { ClosetItem, StylePreferences } from "@/contracts";
import { SIGNUP_STYLES, STYLE_TAGS } from "@/data/styles";
import { builtInLook } from "@/data/looks";
import { RUNWAY, runwayPieces } from "@/data/runway";
import { mergeLibrary } from "@/lib/merge";
import { joinOnboarding, onboardingAt } from "@/lib/onboarding";
import { styleFit } from "@/lib/style-fit";
import { styleMe } from "@/lib/style-me";
import { EMPTY_PREFERENCES, emptyLibrary, outfitSchema, parseLibrary } from "@/state/schema";
import { byId, own } from "./fixtures";

const T = (n: number) => `2026-12-26T10:00:0${n}.000Z`;
describe("signup progress", () => {
  it("is new for an empty browser and done for people with data", () => {
    const d = emptyLibrary();
    expect(onboardingAt(d)).toEqual({ state: "new" }); expect(onboardingAt(d, { signedIn: true })).toEqual({ state: "open", step: 2 });
    expect(onboardingAt({ ...d, closet: [own("a", "tee")] })).toEqual({ state: "done" }); expect(onboardingAt({ ...d, profiles: [{ ...d.profiles[0], updatedAt: T(1) }] })).toEqual({ state: "done" });
    // Half way through, the body is changed already. That must not end it.
    expect(onboardingAt({ ...d, profiles: [{ ...d.profiles[0], updatedAt: T(1) }], onboarding: { step: 4, lookId: "x", updatedAt: T(1) } })).toEqual({ state: "open", step: 4, lookId: "x" });
  });
  it("comes back at the same step, and stores no address or password", async () => {
    vi.resetModules(); const { useLibrary, hydrateAll, pickLibrary } = await import("@/state"); await hydrateAll();
    const l = useLibrary.getState(); l.beginOnboarding("runway-02"); l.passStep(1); l.passStep(2); l.passStep(3, true); l.beginOnboarding();
    const saved = parseLibrary(JSON.parse(JSON.stringify(pickLibrary(useLibrary.getState()))))!.data; expect(saved.onboarding).toMatchObject({ step: 4, skipped: [3], lookId: "runway-02" });
    expect(parseLibrary({ onboarding: { step: 2, updatedAt: T(1), password: "secret", email: "a@b.c" } })!.data.onboarding).toEqual({ step: 2, updatedAt: T(1) });
    l.openStep(3); l.passStep(3); expect(useLibrary.getState().onboarding).toMatchObject({ step: 4, skipped: [] }); l.finishOnboarding(); expect(onboardingAt(pickLibrary(useLibrary.getState()))).toEqual({ state: "done" });
  });
  it("never loses that it was finished", () => {
    const done = { step: 6 as const, doneAt: T(2), updatedAt: T(2) }, late = { step: 3 as const, updatedAt: T(5) };
    expect(joinOnboarding(done, late)).toEqual({ ...late, doneAt: T(2) }); expect(joinOnboarding(late, done)).toEqual({ ...late, doneAt: T(2) });
    expect(mergeLibrary({ ...emptyLibrary(), onboarding: late }, { ...emptyLibrary(), onboarding: done }).onboarding?.doneAt).toBe(T(2));
  });
});

describe("runway looks", () => {
  it("are nine valid looks that can be opened, with their missing pieces named", () => {
    expect(RUNWAY.map((l) => l.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    for (const l of RUNWAY) { expect(outfitSchema.safeParse(l.outfit).success).toBe(true); expect(builtInLook(l.id)).toBe(l.outfit); expect(l.styles.every((s) => STYLE_TAGS.some((t) => t.id === s))).toBe(true); }
    const only = { ...byId, "tee-heavyweight": { ...byId.tee, id: "tee-heavyweight" }, "wide-denim": { ...byId.jeans, id: "wide-denim", glb: null } }, r = runwayPieces(RUNWAY[0], only);
    expect(r.ready.map((i) => i.garmentId)).toEqual(["tee-heavyweight"]); expect(r.missing).toEqual(["wide-denim", "leather-jacket-brown", "retro-sneakers", "watch-silver"]); expect(runwayPieces({ ...RUNWAY[0], outfit: { ...RUNWAY[0].outfit, items: [{ ...r.ready[0], colorId: "pink" }] } }, only).missingColors).toEqual([{ garmentId: "tee-heavyweight", colorId: "pink" }]);
  });
});

describe("chosen styles", () => {
  const prefs = (p: Partial<StylePreferences>): StylePreferences => ({ ...EMPTY_PREFERENCES, ...p });
  it("lists each style once, sixteen of them in signup", () => {
    expect(SIGNUP_STYLES).toHaveLength(16); expect(new Set(STYLE_TAGS.map((t) => t.id)).size).toBe(STYLE_TAGS.length); expect(new Set(STYLE_TAGS.map((t) => t.name.toLowerCase())).size).toBe(STYLE_TAGS.length);
  });
  it("prefers, but never filters, and reads whole words of the person's own", () => {
    const hoodie = { text: "Grey hoodie", fit: "oversized" as const, formality: 0 };
    expect(styleFit(hoodie, prefs({}))).toBe(0); expect(styleFit(hoodie, prefs({ styles: ["streetwear"] }))).toBeGreaterThan(styleFit(hoodie, prefs({ styles: ["formal"] })));
    expect(styleFit(hoodie, prefs({ styles: ["streetwear", "formal"] }))).toBe(styleFit(hoodie, prefs({ styles: ["streetwear"] })));
    expect(styleFit({ text: "Lace top" }, prefs({ customStyles: ["lace"] }))).toBeGreaterThan(0.5); expect(styleFit({ text: "Shoelaces" }, prefs({ customStyles: ["lace"] }))).toBe(0);
  });
  it("leads Style Me towards the chosen style without changing what is possible", () => {
    const c = (id: string, g: string, p: Partial<ClosetItem> = {}) => own(id, g, { colors: ["#161616"], ...p });
    const closet = [c("plain", "tee", { name: "Plain tee" }), c("track", "tee", { name: "Track jersey" }), c("j", "jeans"), c("s", "sneakers")];
    const first = (p?: StylePreferences) => styleMe(closet, byId, { preferences: p }).looks[0].itemIds;
    expect(first(prefs({ customStyles: ["track"] }))).toContain("track"); expect(first(prefs({ customStyles: ["plain"] }))).toContain("plain");
    expect(styleMe(closet, byId, { preferences: prefs({ styles: ["formal"] }) }).looks.length).toBe(styleMe(closet, byId).looks.length);
  });
});
