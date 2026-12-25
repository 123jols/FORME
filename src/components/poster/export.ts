import type { PosterAssets } from "./assets";
import { renderPoster } from "./render";
import { DESIGN_WIDTH, FORMATS } from "./styles";
import type { PosterConfig } from "./types";

export type PosterFile = "png" | "transparent" | "jpeg" | "pdf";

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("The poster is too large for this browser to save."))), type, quality));

const jpegOf = async (config: PosterConfig, assets: PosterAssets) => {
  const { canvas } = await renderPoster({ ...config, background: { ...config.background, transparent: false } }, assets);
  try { return await toBlob(canvas, "image/jpeg", 0.94); } finally { release(canvas); }
};
/** iOS keeps canvas memory until it is told otherwise. */
const release = (canvas: HTMLCanvasElement) => { canvas.width = canvas.height = 0; };

export async function exportPoster(config: PosterConfig, assets: PosterAssets, kind: PosterFile): Promise<Blob> {
  if (kind === "pdf") return exportLookbook([config], async () => assets);
  if (kind === "jpeg") return jpegOf(config, assets);
  // Only the PNG can hold transparency; JPEG and PDF would turn it black.
  const transparent = kind === "transparent" || config.background.transparent;
  const { canvas } = await renderPoster({ ...config, background: { ...config.background, transparent } }, assets);
  try { return await toBlob(canvas, "image/png"); } finally { release(canvas); }
}

/** One page per look. Pictures are asked for page by page, so only one look is in memory at a time. */
export async function exportLookbook(pages: PosterConfig[], load: (page: PosterConfig, index: number) => Promise<PosterAssets>, onPage?: (done: number, of: number) => void): Promise<Blob> {
  if (!pages.length) throw new Error("Choose at least one look.");
  const { jsPDF } = await import("jspdf");
  // 150 dots per inch at 1080 wide, so a story prints 18 cm across.
  const size = (c: PosterConfig): [number, number] => [DESIGN_WIDTH * (72 / 150), FORMATS[c.format].units * (72 / 150)];
  const pdf = new jsPDF({ unit: "pt", format: size(pages[0]), orientation: "portrait", compress: true });
  for (const [i, page] of pages.entries()) {
    if (i) pdf.addPage(size(page), "portrait");
    const jpeg = await jpegOf(page, await load(page, i));
    pdf.addImage(new Uint8Array(await jpeg.arrayBuffer()), "JPEG", 0, 0, ...size(page));
    onPage?.(i + 1, pages.length);
  }
  return pdf.output("blob");
}
export const posterFileName = (c: PosterConfig, kind: PosterFile) =>
  `forme-${`${c.number} ${c.title}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${c.format}.${kind === "jpeg" ? "jpg" : kind === "pdf" ? "pdf" : "png"}`;
