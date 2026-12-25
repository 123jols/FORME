import type { ZodType } from "zod";
import { badRequest, HttpError, tooLarge } from "./errors";

/** Reads a request or response body and stops as soon as it passes `maxBytes`, whatever Content-Length claims. */
export async function readBytes(source: Request | Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (Number(source.headers.get("content-length") ?? 0) > maxBytes) throw tooLarge();
  if (!source.body) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = source.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** JSON body, limited and validated. Requiring the JSON content type also rules out cross-site form posts. */
export async function readJson<T>(request: Request, schema: ZodType<T>, maxBytes = 256 * 1024): Promise<T> {
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) {
    throw new HttpError(415, "unsupported_type", "Send JSON.");
  }
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await readBytes(request, maxBytes)));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw badRequest("That is not valid JSON.");
  }
  return schema.parse(value);
}
