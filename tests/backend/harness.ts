import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { vi } from "vitest";
import type { ClosetItem, SavedLook } from "@/contracts";
import { localAuth } from "@/server/auth/local";
import { delivered } from "@/server/auth/outbox";
import { closeDb, systemTx } from "@/server/db";

/** Creating the database takes seconds, more when the machine is busy. Give it to beforeAll. */
export const START_MS = 90_000;
/** A fresh, opened database and image folder. Returns the clean-up. */
export async function freshBackend(): Promise<() => Promise<void>> {
  const folder = mkdtempSync(join(tmpdir(), "forme-backend-"));
  vi.stubEnv("FORME_DATA_DIR", folder);
  await systemTx((q) => q("select 1"));
  return async () => { await delivered(); await closeDb(); rmSync(folder, { recursive: true, force: true }); };
}
/** An account whose address is confirmed. */
export async function newUser(name: string): Promise<string> {
  const { madeId } = await localAuth.signUp(new Request("http://forme.test/"), `${name}@example.com`, "a long password");
  await systemTx((q) => q("update auth.users set email_confirmed_at = now() where id = $1", [madeId!]));
  return madeId!;
}

export const T = (n: number) => new Date(Date.UTC(2026, 5, 1, 0, 0, n)).toISOString();
export const look = (id: string, updated = T(0), p: Partial<SavedLook> = {}): SavedLook => ({
  id, number: 9, name: id, items: [{ garmentId: "tee-heavyweight", colorId: "white", fabric: "jersey", fit: "relaxed", controls: { sleeveRoll: 0.4 } }, { garmentId: "wide-denim", colorId: "x", hex: "#112233", fabric: "denim", fit: "regular", controls: {} }],
  pose: "pocket", appearance: "porcelain", tags: ["a"], occasions: ["daily"], createdAt: T(0), updatedAt: updated, scene: null,
  lighting: { azimuth: 10, elevation: 40, intensity: 1, softness: 0.5 }, favorite: false, ...p,
});
export const owned = (id: string, p: Partial<ClosetItem> = {}): ClosetItem => ({
  id, name: id, slot: "top", type: "T-shirt", colors: ["#ffffff"], season: ["hot"], occasions: [], worn: ["2026-05-01"], laundry: "clean", favorite: false, createdAt: T(0), ...p,
});
