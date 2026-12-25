import { expect, test } from "@playwright/test";

test("the browser renders WebGL on real hardware", async ({ page }) => {
  await page.goto("about:blank");
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "none";
  });
  console.log("renderer:", renderer);
  expect(renderer).toMatch(/Direct3D11/);
  expect(renderer).not.toMatch(/SwiftShader|Basic Render|none/i);
});
