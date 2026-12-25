import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, Texture } from "three";
import type { BlobRef } from "@/contracts";
import { loadBlob } from "@/state/blobs";
import { createPool, type Budget, type Pool } from "../quality";

/** near: worn, close up and in saved pictures. far: on the rail and in furniture. */
export type PictureSize = "near" | "far";
const ATLAS: Record<PictureSize, number> = { near: 2048, far: 1024 }, PRINT: Record<PictureSize, number> = { near: 2048, far: 512 };
export interface Picture { texture: Texture; /** width / height */ aspect: number }

/** What a pool of pictures is asked for. */
export const pictureKey = (kind: "atlas" | "print", size: PictureSize, ref: BlobRef) => JSON.stringify([kind, size, ref]);

/** The person's pictures as textures. Decoded away from the main thread where the browser can, and never larger than they are used. */
export function createPictures(budget: Budget, anisotropy: number): Pool<Picture> {
  return createPool<Picture>({
    budget, parallel: 1, // one large photo at a time, for phones
    async load(key, signal) {
      const [kind, size, ref] = JSON.parse(key) as ["atlas" | "print", PictureSize, BlobRef], blob = await loadBlob(ref, signal);
      if (!blob) throw new Error("This picture is no longer on this device.");
      signal.throwIfAborted();
      const print = kind === "print", most = (print ? PRINT : ATLAS)[size];
      let bitmap = await createImageBitmap(blob, { premultiplyAlpha: print ? "premultiply" : "none" });
      const k = most / Math.max(bitmap.width, bitmap.height), aspect = bitmap.width / bitmap.height;
      if (k < 1) {
        const small = await createImageBitmap(bitmap, { resizeWidth: Math.max(1, Math.round(bitmap.width * k)), resizeHeight: Math.max(1, Math.round(bitmap.height * k)), resizeQuality: "high", premultiplyAlpha: print ? "premultiply" : "none" });
        bitmap.close(); bitmap = small;
      }
      const texture = new Texture(bitmap);
      texture.flipY = false; texture.generateMipmaps = true; texture.minFilter = LinearMipmapLinearFilter; texture.magFilter = LinearFilter; texture.anisotropy = anisotropy;
      texture.wrapS = texture.wrapT = print ? RepeatWrapping : ClampToEdgeWrapping;
      // A print keeps its numbers as they are; the shader turns them into light after taking the cover out.
      texture.colorSpace = print ? NoColorSpace : SRGBColorSpace;
      texture.needsUpdate = true;
      return { texture, aspect };
    },
    bytes: ({ texture }) => { const i = texture.image as ImageBitmap; return i.width * i.height * 4 * 1.34; },
    dispose: ({ texture }) => { texture.dispose(); (texture.image as ImageBitmap).close(); },
  });
}
