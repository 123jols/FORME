import type { MeshPhysicalMaterial } from "three";
import { exposure } from "./piece";

/** Fades with a pattern of dots that averages to a smooth one, so nothing needs sorting. */
export function fadeWith(m: MeshPhysicalMaterial, fade: { value: number }): MeshPhysicalMaterial {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFade: fade, uShot: exposure });
    s.fragmentShader = `uniform float uFade, uShot;\n${s.fragmentShader}`.replace("#include <color_fragment>", `#include <color_fragment>
      if (uFade < 0.999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uShot * 0.618034) >= uFade) discard;`);
  };
  m.customProgramCacheKey = () => "rack-fade";
  return m;
}
