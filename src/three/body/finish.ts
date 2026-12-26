import { Color, MeshPhysicalMaterial, Vector4, type Vector2 } from "three";
import type { MannequinFinish } from "@/contracts";

interface Look { color: string; roughness: number; metalness?: number; clearcoat?: number; clearcoatRoughness?: number }
/** Colours are what the paint looks like under neutral light, so the porcelain stays below pure white and keeps its form. */
const FINISHES: Record<MannequinFinish, Look> = {
  porcelain: { color: "#dcdcdc", roughness: 0.46, clearcoat: 0.12, clearcoatRoughness: 0.42 },
  ivory: { color: "#e2d6c1", roughness: 0.52, clearcoat: 0.08, clearcoatRoughness: 0.5 },
  graphite: { color: "#4a4b4d", roughness: 0.58 },
  silver: { color: "#b9babb", roughness: 0.34, metalness: 0.92 },
  charcoal: { color: "#2f2f30", roughness: 0.66 },
  black: { color: "#121213", roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.28 },
};

/** Planes in the rest pose, left and right: skin beyond them is inside a pocket and not drawn. w beyond any body: off. */
export interface Cuts { l: Vector4; r: Vector4 }
export const NO_CUT = 1e3;
/** The plain fitted layer of a mannequin without clothes, drawn onto its surface. x: vest, y: shorts, each 0 or 1. */
export interface Layer { value: Vector2 }
/** How far inside the vest and inside the shorts a point lies; below zero is outside. `arm` is its share of arm, 0..1. In the space of the base mesh, so the layer keeps its place on every body. */
export function layerAt(x: number, y: number, z: number, arm: number): [vest: number, shorts: number] {
  const front = Math.min(1, Math.max(0, (z + 0.05) / 0.13)), neck = Math.hypot(x / 0.1, (y - 1.485) / (0.07 + 0.075 * front)) - 1;
  return [Math.min(neck * 0.1, (0.42 - arm) * 0.1, y - 0.985, 1.47 - y), Math.min(1.015 - y, y - 0.62, (0.42 - arm) * 0.1)];
}
export function createFinish(cuts: Cuts, layer: Layer): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ name: "mannequin" });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cutL: { value: cuts.l }, cutR: { value: cuts.r }, uLayer: layer });
    s.vertexShader = `attribute vec2 aLayer; varying vec2 vLayer; varying vec3 vRest;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRest = position; vLayer = aLayer;");
    s.fragmentShader = `uniform vec4 cutL, cutR; uniform vec2 uLayer; varying vec2 vLayer; varying vec3 vRest; float cloth = 0.0;\n${s.fragmentShader}`.replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
      vec4 cut = vRest.x > 0.0 ? cutL : cutR;
      float past = dot(vRest, cut.xyz) - cut.w; // a hand's length only: the plane goes on through the shin and the foot, which shorts leave bare
      if (past > 0.0 && past < 0.2) discard;`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 edge = max(fwidth(vLayer), vec2(1e-5)) * 0.75, worn = smoothstep(-edge, edge, vLayer) * uLayer;
        cloth = max(worn.x, worn.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.3333)) > 0.25 ? diffuseColor.rgb * vec3(0.60, 0.59, 0.575) : diffuseColor.rgb * 2.2 + 0.035, cloth);`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.92, cloth);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - cloth;");
  };
  return m;
}
/** Moves the material part of the way to a finish, for a soft change. t = 1 sets it. */
export function applyFinish(m: MeshPhysicalMaterial, finish: MannequinFinish, t = 1): void {
  const f = FINISHES[finish], mix = (a: number, b: number) => a + (b - a) * t;
  m.color.lerp(new Color(f.color), t);
  m.roughness = mix(m.roughness, f.roughness);
  m.metalness = mix(m.metalness, f.metalness ?? 0);
  m.clearcoat = mix(m.clearcoat, f.clearcoat ?? 0);
  m.clearcoatRoughness = mix(m.clearcoatRoughness, f.clearcoatRoughness ?? 0.4);
}
