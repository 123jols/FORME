import { CanvasTexture, Color, MeshBasicMaterial, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, ShaderChunk, SRGBColorSpace, TextureLoader, Vector4, type Texture } from "three";
import type { ClosetFinish } from "@/contracts";
import { dressMaterial } from "../garments/materials";
import { random } from "../stage/sets/kit";

/** Light strips the shader can tell apart: one per opening. */
export const STRIPS = 32;
/** Shared by everything that stands inside the furniture. */
export interface StripLight { /** x from, x to, y, z of each strip, world metres. */ lines: { value: Vector4[] }; /** Strength per opening. */ power: { value: number[] }; warm: { value: Color } }
export const createStripLight = (): StripLight => ({
  lines: { value: Array.from({ length: STRIPS }, () => new Vector4()) }, power: { value: new Array<number>(STRIPS).fill(0) }, warm: { value: new Color("#ffe0bf") },
});

/**
 * The studio's own light, plus what a cabinet does to it. Attribute aCell: number of the opening (-1 outside), and how much of the room the point sees.
 * The strip is worked out here instead of with a lamp in the scene, which would recompile the mannequin's materials and light the whole studio.
 */
export function lightInside<M extends MeshPhysicalMaterial>(m: M, strip: StripLight, key = ""): M {
  const before = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, gl) => {
    before(s, gl);
    Object.assign(s.uniforms, { uLines: strip.lines, uPower: strip.power, uWarm: strip.warm });
    s.vertexShader = `attribute vec2 aCell; varying vec3 vRoom; flat varying float vCell; varying float vOpen;\n${s.vertexShader}`.replace("#include <project_vertex>", `#include <project_vertex>
      vec4 roomAt = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        roomAt = instanceMatrix * roomAt;
      #endif
      vRoom = (modelMatrix * roomAt).xyz; vCell = aCell.x; vOpen = aCell.y;`);
    s.fragmentShader = `uniform vec4 uLines[${STRIPS}]; uniform float uPower[${STRIPS}]; uniform vec3 uWarm; varying vec3 vRoom; flat varying float vCell; varying float vOpen;\n${s.fragmentShader}`
      // The rim lights throw no shadows, so they would shine through the back of the furniture.
      .replace("#include <lights_fragment_begin>", ShaderChunk.lights_fragment_begin.replace("getDirectionalLightInfo( directionalLight, directLight );", `getDirectionalLightInfo( directionalLight, directLight );
        #if UNROLLED_LOOP_INDEX >= NUM_DIR_LIGHT_SHADOWS
        directLight.color *= step(0.995, vOpen);
        #endif`))
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        // Large white cards beside the camera lift flat fronts, as in any furniture photograph.
        reflectedLight.indirectDiffuse += material.diffuseContribution * 0.085;
        reflectedLight.indirectDiffuse *= vOpen; reflectedLight.indirectSpecular *= vOpen * vOpen;
        int box = int(floor(vCell + 0.5));
        if (box >= 0 && uPower[box] > 0.0) {
          vec4 l = uLines[box]; vec3 to = vec3(clamp(vRoom.x, l.x, l.y), l.z, l.w) - vRoom;
          float d = sqrt(dot(to, to) + 0.004); vec3 up = inverseTransformDirection(normal, viewMatrix);
          // Wrapped a little, because the light also comes back from the wood around it.
          float facing = max(0.0, (dot(up, to / d) + 0.22) / 1.22);
          reflectedLight.directDiffuse += material.diffuseContribution * uWarm * uPower[box] * facing / (d * (1.0 + 1.7 * d) * 3.14159);
        }`);
  };
  m.customProgramCacheKey = () => `closet${key}`;
  return m;
}

const images = new TextureLoader();
const maps = new Map<string, Promise<Texture | null>>();
/** One metre of veneer per tile, grain along u. */
function wood(name: "oak" | "walnut" | "blackoak", kind: "diff" | "rough", anisotropy: number): Promise<Texture | null> {
  const url = `/assets/closet/${name}-${kind}.webp`;
  let p = maps.get(url);
  if (!p) {
    p = images.loadAsync(url).then((t) => { t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = anisotropy; t.colorSpace = kind === "diff" ? SRGBColorSpace : NoColorSpace; return t; }, () => null);
    maps.set(url, p);
  }
  return p;
}
/** Hairlines along u for brushed metal, or the faint orange peel of sprayed lacquer. Used for roughness and height. */
function grain(kind: "brush" | "lacquer"): CanvasTexture {
  const n = 512, c = document.createElement("canvas"), r = random(kind === "brush" ? 7 : 11); c.width = c.height = n;
  const g = c.getContext("2d")!;
  if (kind === "brush") {
    g.fillStyle = "#8a8a8a"; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 5200; i++) {
      const v = 90 + r() * 110, y = r() * n, x = r() * n, w = 60 + r() * 380; g.fillStyle = `rgba(${v},${v},${v},${0.1 + r() * 0.3})`;
      for (const o of [0, -n]) g.fillRect(x + o, y, w, 0.5 + r() * 0.7);
    }
  } else {
    const px = g.createImageData(n, n);
    for (let i = 0; i < px.data.length; i += 4) { const v = 120 + r() * 16; px.data[i] = px.data[i + 1] = px.data[i + 2] = v; px.data[i + 3] = 255; }
    g.putImageData(px, 0, 0);
  }
  const t = new CanvasTexture(c); t.wrapS = t.wrapT = RepeatWrapping; t.repeat.setScalar(kind === "brush" ? 3 : 5); t.anisotropy = 8;
  return t;
}

/** What the parts of the furniture are made of. dark: things that should not be noticed. */
export type Part = "outer" | "inner" | "metal" | "felt" | "canvas" | "dark" | "leather";
interface Skin { color: string; wood?: "oak" | "walnut" | "blackoak"; brushed?: boolean; lacquer?: boolean; rough: number; metal?: number }
interface FinishSkin { outer: Skin; inner: Skin; metal: string; felt: string; canvas: string; leather: string; strip: number }
const FINISH: Record<ClosetFinish, FinishSkin> = {
  white: { outer: { color: "#fbfaf7", lacquer: true, rough: 0.52 }, inner: { color: "#f0f6fc", wood: "oak", rough: 0.62 }, metal: "#e2e2e0", felt: "#b9b3a8", canvas: "#ded8cc", leather: "#a5774d", strip: 0.85 },
  oak: { outer: { color: "#e9edf0", wood: "oak", rough: 0.6 }, inner: { color: "#f0f6fc", wood: "oak", rough: 0.62 }, metal: "#e2e2e0", felt: "#a9a297", canvas: "#e4ded2", leather: "#94683f", strip: 0.85 },
  walnut: { outer: { color: "#7e6f66", wood: "walnut", rough: 0.55 }, inner: { color: "#998677", wood: "walnut", rough: 0.6 }, metal: "#b3a894", felt: "#7d766c", canvas: "#cfc7b8", leather: "#5a3a25", strip: 1.15 },
  aluminium: { outer: { color: "#d3d5d7", brushed: true, rough: 0.46, metal: 0.3 }, inner: { color: "#e4e3df", lacquer: true, rough: 0.6 }, metal: "#d2d4d5", felt: "#8f9092", canvas: "#d9d8d4", leather: "#33302d", strip: 0.75 },
  graphite: { outer: { color: "#3b3d3f", lacquer: true, rough: 0.56 }, inner: { color: "#a39c94", wood: "blackoak", rough: 0.6 }, metal: "#7f8183", felt: "#4a4a4a", canvas: "#8c8a85", leather: "#26211d", strip: 1.3 },
};

export class ClosetMaterials {
  readonly strip = createStripLight();
  readonly parts: Record<Part, MeshPhysicalMaterial>;
  /** Diffuser of the light strips. */ readonly glow = new MeshBasicMaterial({ color: new Color("#ffe2bd").multiplyScalar(1.5) });
  private brush: CanvasTexture | null = null;
  private peel: CanvasTexture | null = null;
  private finish: ClosetFinish | null = null;
  power = 0.3;

  constructor(private readonly anisotropy: number, private readonly changed: () => void) {
    const make = (rough: number, metalness = 0) => lightInside(new MeshPhysicalMaterial({ roughness: rough, metalness }), this.strip);
    this.parts = { outer: make(0.5), inner: make(0.6), metal: make(0.3, 0.82), felt: make(1), canvas: make(0.95), dark: make(0.9), leather: make(0.6) };
    this.parts.dark.color.set("#26241f"); this.parts.felt.sheen = 0.5; this.parts.felt.sheenRoughness = 0.7;
  }
  set(finish: ClosetFinish): void {
    if (finish === this.finish) return;
    this.finish = finish;
    const f = FINISH[finish], p = this.parts;
    p.metal.color.set(f.metal); p.metal.roughness = 0.72; p.metal.roughnessMap = p.metal.bumpMap = this.brush ??= grain("brush"); p.metal.bumpScale = 0.12;
    p.felt.color.set(f.felt); void dressMaterial(p.canvas, { fabric: "canvas", hex: f.canvas }, this.anisotropy).then(this.changed); p.leather.color.set(f.leather); this.power = f.strip;
    void this.skin(p.outer, f.outer, finish); void this.skin(p.inner, f.inner, finish);
  }
  private async skin(m: MeshPhysicalMaterial, s: Skin, finish: ClosetFinish): Promise<void> {
    const [map, rough] = s.wood ? await Promise.all([wood(s.wood, "diff", this.anisotropy), wood(s.wood, "rough", this.anisotropy)]) : [null, null];
    if (this.finish !== finish) return; // changed again while loading
    const fine = s.brushed ? (this.brush ??= grain("brush")) : s.lacquer ? (this.peel ??= grain("lacquer")) : null;
    m.color.set(s.color); m.metalness = s.metal ?? 0; m.map = map; m.roughnessMap = rough ?? (s.brushed ? fine : null); m.roughness = m.roughnessMap ? Math.min(1, s.rough * 1.55) : s.rough;
    m.bumpMap = fine; m.bumpScale = s.brushed ? 0.1 : 0.05; m.needsUpdate = true;
    this.changed();
  }
  dispose(): void { for (const m of Object.values(this.parts)) m.dispose(); this.glow.dispose(); this.brush?.dispose(); this.peel?.dispose(); }
}
