import { type MeshPhysicalMaterial, type Texture, Vector2, Vector4 } from "three";
import type { GarmentPrint } from "@/contracts";
import { placePrint, type PhotoPanels } from "./place";

/** What a piece shows of the person's own garment. Both are optional: a photo without a print, or a print on one of our colours. */
export interface ClothPicture { /** The atlas made from the photos. */ photo?: Texture | null; print?: { texture: Texture; aspect: number; at: Omit<GarmentPrint, "image"> } | null }
interface Uniforms {
  photoMap: { value: Texture | null }; photoOn: { value: boolean };
  printMap: { value: Texture | null }; printOn: { value: boolean }; printTile: { value: boolean };
  printBox: { value: Vector4 }; printTurn: { value: Vector2 }; printClip: { value: Vector4 };
}

const HEAD = `
  uniform sampler2D photoMap, printMap; uniform bool photoOn, printOn, printTile;
  uniform vec4 printBox, printClip; uniform vec2 printTurn; varying vec2 vPhoto;`;
/**
 * Runs in place of the garment colour, before baked shade, lining and light, so folds and weave stay ours and the picture stays the person's.
 * Pictures are read one step sharper than usual: many shifted exposures are averaged, which takes care of the flicker that would cause.
 */
const BODY = `
  if (gl_FrontFacing && vPhoto.x >= 0.0) {
    vec2 du = dFdx(vPhoto) * 0.66, dv = dFdy(vPhoto) * 0.66;
    // The studio gives matt cloth a little less than full light; measured against photos, this brings their colours back.
    if (photoOn) diffuseColor.rgb = min(textureGrad(photoMap, vPhoto, du, dv).rgb * 1.18, vec3(1.0));
    if (printOn && all(greaterThanEqual(vPhoto, printClip.xy)) && all(lessThanEqual(vPhoto, printClip.zw))) {
      mat2 turn = mat2(printTurn.x, -printTurn.y, printTurn.y, printTurn.x);
      vec2 q = turn * (vPhoto - printBox.xy) / printBox.zw + 0.5, qx = turn * du / printBox.zw, qy = turn * dv / printBox.zw;
      vec2 soft = max(abs(qx) + abs(qy), vec2(1e-5)), edge = smoothstep(vec2(0.0), soft, q) * smoothstep(vec2(0.0), soft, 1.0 - q);
      vec4 ink = textureGrad(printMap, printTile ? fract(q) : q, qx, qy);
      // Stored with the colour already multiplied by its cover, as pictures are filtered best. Taken apart here, then mixed as light.
      vec3 c = ink.rgb / max(ink.a, 0.004);
      c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
      diffuseColor.rgb = mix(diffuseColor.rgb, c, ink.a * (printTile ? 1.0 : edge.x * edge.y));
    }
  }`;

/** The photo already shows how its cloth shines. A second shine on top would only make its colours pale. */
const SHINE = `
  if (photoOn && gl_FrontFacing && vPhoto.x >= 0.0) {
    material.specularColor *= 0.15; material.specularColorBlended *= 0.15; material.specularF90 *= 0.15;
    #ifdef USE_SHEEN
      material.sheenColor = vec3(0.0);
    #endif
  }`;

/** Lays a photo and a print onto a cloth material. Colour only: normal and roughness maps go on as they are. Setting again never compiles again. */
export function dressPhoto(m: MeshPhysicalMaterial, panels: PhotoPanels | null, picture: ClothPicture | null): void {
  let u = m.userData.photo as Uniforms | undefined;
  if (!u) {
    if (!picture?.photo && !picture?.print) return;
    const own: Uniforms = u = {
      photoMap: { value: null }, photoOn: { value: false }, printMap: { value: null }, printOn: { value: false }, printTile: { value: false },
      printBox: { value: new Vector4(0, 0, 1, 1) }, printTurn: { value: new Vector2(1, 0) }, printClip: { value: new Vector4(0, 0, 1, 1) },
    };
    m.userData.photo = own;
    const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, gl) => {
      before(s, gl);
      Object.assign(s.uniforms, own);
      s.vertexShader = `#ifndef USE_UV1\nattribute vec2 uv1;\n#endif\nvarying vec2 vPhoto;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\n vPhoto = uv1;");
      s.fragmentShader = `${HEAD}\n${s.fragmentShader}`.replace("#include <map_fragment>", `#include <map_fragment>${BODY}`).replace("#include <lights_physical_fragment>", `#include <lights_physical_fragment>${SHINE}`);
    };
    m.customProgramCacheKey = () => `${key()}|photo`;
    m.needsUpdate = true;
  }
  const print = panels && picture?.print;
  u.photoMap.value = picture?.photo ?? null; u.photoOn.value = !!picture?.photo;
  u.printMap.value = print?.texture ?? null; u.printOn.value = !!print;
  if (!print || !panels) return;
  const p = placePrint(print.at, panels, print.aspect);
  u.printTile.value = print.at.repeat; u.printBox.value.set(p.x, p.y, p.w, p.h); u.printTurn.value.set(p.cos, p.sin); u.printClip.value.set(...p.clip);
}
