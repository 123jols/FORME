import { expect, test } from "vitest";
import { monthDays, shiftMonth } from "./month";

test("February of a leap year fills whole weeks from Monday", () => {
  const d = monthDays("2028-02"); // starts on a Tuesday
  expect(d.length % 7).toBe(0);
  expect(d.slice(0, 2)).toEqual([null, "2028-02-01"]);
  expect(d.filter(Boolean)).toHaveLength(29);
});
test("months roll over the year", () => {
  expect([shiftMonth("2026-12", 1), shiftMonth("2026-01", -1), shiftMonth("2026-05", 0)]).toEqual(["2027-01", "2025-12", "2026-05"]);
});
