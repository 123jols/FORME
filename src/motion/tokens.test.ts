import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { durationMs, ease } from "./tokens";

it("matches the CSS tokens", () => {
  const css = readFileSync("src/styles/tokens.css", "utf8").replace(/\s+/g, "");
  for (const [name, ms] of Object.entries(durationMs)) expect(css).toContain(`--dur-${name}:${ms}ms;`);
  expect(css).toContain(`--ease-out:cubic-bezier(${ease.out});`);
  expect(css).toContain(`--ease-in:cubic-bezier(${ease.in});`);
  expect(css).toContain(`--ease-in-out:cubic-bezier(${ease.inOut});`);
});
