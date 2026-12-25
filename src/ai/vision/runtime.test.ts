import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// A runtime from another version than the installed package fails only in the browser, so compare here.
it.each(["mjs", "wasm"])("serves the installed onnxruntime-web .%s", (ext) => {
  const file = `ort-wasm-simd-threaded.${ext}`;
  expect(readFileSync(`public/assets/ort/${file}`).equals(readFileSync(`node_modules/onnxruntime-web/dist/${file}`))).toBe(true);
});
