import {
  Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture,
} from "three";
import type { FabricId } from "@/contracts";

interface FabricLook { /** Metres covered by one texture tile. */ size: number; rough: number; /** Average of the roughness map, so that `rough` is what the eye gets. */ mean?: number; metal?: number; normal: number; sheen?: number; coat?: number; /** Has no texture files. */ plain?: true }
export const FABRICS: Record<FabricId, FabricLook> = {
  leather: { size: 0.3, rough: 0.45, mean: 0.47, normal: 0.55, coat: 0.2 },
  suede: { size: 0.3, rough: 0.96, mean: 0.97, normal: 0.5, sheen: 0.5 },
  denim: { size: 0.12, rough: 0.92, mean: 0.9, normal: 0.9 },
  cotton: { size: 0.1, rough: 0.93, mean: 0.95, normal: 0.45, sheen: 0.15 },
  mesh: { size: 0.06, rough: 0.72, mean: 0.7, normal: 0.8, sheen: 0.1 },
  jersey: { size: 0.08, rough: 0.94, mean: 0.96, normal: 0.5, sheen: 0.2 },
  fleece: { size: 0.2, rough: 0.98, mean: 0.98, normal: 0.7, sheen: 0.4 },
  knit: { size: 0.12, rough: 0.95, mean: 0.97, normal: 1, sheen: 0.3 },
  linen: { size: 0.12, rough: 0.9, mean: 0.92, normal: 0.8 },
  /** Dry polyester with a faint gloss. The holes are too small to see at life size, so it has no maps of its own yet. */
  wool: { size: 0.15, rough: 0.95, mean: 0.97, normal: 0.6, sheen: 0.3 },
  twill: { size: 0.08, rough: 0.88, mean: 0.92, normal: 0.6 },
  nylon: { size: 0.08, rough: 0.55, mean: 0.82, normal: 0.4 },
  pinstripe: { size: 0.12, rough: 0.92, mean: 0.95, normal: 0.6 },
  canvas: { size: 0.1, rough: 0.92, mean: 0.94, normal: 0.8 },
  rubber: { size: 0.1, rough: 0.7, mean: 0.86, normal: 0.3 },
  metal: { size: 0.1, rough: 0.24, metal: 1, normal: 0, plain: true },
  acetate: { size: 0.1, rough: 0.16, normal: 0, coat: 0.6, plain: true },
};

const MATTE: ReadonlySet<FabricId> = new Set<FabricId>(["suede", "denim", "cotton", "mesh", "jersey", "fleece", "knit", "linen", "wool", "twill", "pinstripe", "canvas"]);

const images = new TextureLoader();
const textures = new Map<string, Promise<Texture | null>>();
/** Fabric maps live for the whole session: there are few of them and every garment shares them. */
function fabricMap(fabric: FabricId, kind: "normal" | "rough" | "albedo", anisotropy: number): Promise<Texture | null> {
  const url = `/assets/fabrics/${fabric}/${kind}.webp`;
  let p = textures.get(url);
  if (!p) {
    p = images.loadAsync(url).then((t) => {
      t.wrapS = t.wrapT = RepeatWrapping; t.anisotropy = anisotropy; t.repeat.setScalar(1 / FABRICS[fabric].size);
      if (kind === "albedo") t.colorSpace = SRGBColorSpace;
      return t;
    }, () => null);
    textures.set(url, p);
  }
  return p;
}

/** One stitch and one gap, as an alpha mask. */
let dash: DataTexture | null = null;
function stitchMask(): DataTexture {
  if (dash) return dash;
  const w = 32, data = new Uint8Array(w * 4);
  for (let x = 0; x < w; x++) data.fill(x < 23 ? 255 : 0, x * 4, x * 4 + 4);
  dash = new DataTexture(data, w, 1);
  dash.wrapS = RepeatWrapping; dash.repeat.set(1 / 0.0036, 1); dash.magFilter = LinearFilter; dash.minFilter = LinearMipmapLinearFilter; dash.generateMipmaps = true; dash.needsUpdate = true;
  return dash;
}

/** `look` extras on a GLB material, for parts such as gum soles, heel stacks and watch glass. */
export interface PartLook { fabric?: FabricId; /** Fixed colour. */ hex?: string; /** Multiplies the garment colour when there is no hex. */ tint?: number; rough?: number; metal?: number; coat?: number; opacity?: number; /** Colour of the lining, seen on the back of the cloth where vertex alpha is 1. */ inside?: string; /** File beside the GLB: where the cloth is washed out (red) or darker (green), in the photo layout (uv1). */ wash?: string }
export function readLook(raw: unknown): PartLook | undefined {
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Record<string, unknown>, num = (k: string) => (typeof r[k] === "number" ? r[k] : undefined);
  return {
    fabric: typeof r.fabric === "string" && r.fabric in FABRICS ? (r.fabric as FabricId) : undefined,
    hex: typeof r.hex === "string" ? r.hex : undefined, tint: num("tint"), rough: num("rough"), metal: num("metal"), coat: num("coat"), opacity: num("opacity"), inside: typeof r.inside === "string" ? r.inside : undefined,
    wash: typeof r.wash === "string" && /^[a-z0-9-]+\.wash\.webp$/.test(r.wash) ? r.wash : undefined,
  };
}
export interface Look { fabric: FabricId; hex: string; rough?: number; metal?: number; coat?: number; opacity?: number; inside?: string; wash?: string }
const FIXED: Record<string, { fabric: FabricId; hex: string }> = {
  hardware: { fabric: "metal", hex: "#b9b9b6" }, sole: { fabric: "rubber", hex: "#e9e6de" }, outsole: { fabric: "rubber", hex: "#5b5850" }, dial: { fabric: "acetate", hex: "#d8d6cc" }, lens: { fabric: "acetate", hex: "#ffffff" },
};
/** What a mesh part is made of, given the garment's fabric and colour. */
export function partLook(slot: string, look: Look, own?: PartLook): Look {
  if (own) {
    const { rough, metal, coat, opacity, inside, wash } = own, hex = own.hex ?? `#${new Color(look.hex).multiplyScalar(own.tint ?? 1).getHexString()}`;
    return { fabric: own.fabric ?? look.fabric, hex, rough, metal, coat, opacity, inside, wash };
  }
  if (FIXED[slot]) return FIXED[slot];
  const c = new Color(look.hex), dark = c.getHSL({ h: 0, s: 0, l: 0 }).l < 0.25;
  if (slot === "rib") return { fabric: "knit", hex: look.hex };
  if (slot === "lining") return { fabric: "twill", hex: `#${c.multiplyScalar(0.55).getHexString()}` };
  if (slot === "accent") return { fabric: look.fabric, hex: dark ? "#d9d6cd" : "#2a2a2c" };
  if (slot === "suede") return { fabric: "suede", hex: `#${c.multiplyScalar(dark ? 1.5 : 0.8).getHexString()}` };
  if (slot === "lace") return { fabric: "canvas", hex: look.hex };
  if (slot === "stitch") { // thread matches leather, and stands out a little on cloth
    const quiet = look.fabric === "leather" || look.fabric === "suede" || look.fabric === "mesh";
    return { fabric: "cotton", hex: `#${(dark ? c.lerp(new Color("#ffffff"), quiet ? 0.035 : 0.14) : c.multiplyScalar(quiet ? 0.8 : 0.72)).getHexString()}` };
  }
  return look;
}

export function createMaterial(slot: string): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ side: DoubleSide, vertexColors: true });
  m.name = slot;
  if (slot === "stitch") { m.alphaMap = stitchMask(); m.alphaTest = 0.4; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; }
  return m;
}

/** Lining without a second layer of triangles: the back of the cloth gets its own colour and a satin finish. */
function lineInside(m: MeshPhysicalMaterial, hex: string): void {
  const had = m.userData.inside as { value: Color } | undefined;
  if (had) { had.value.set(hex); return; }
  const inside = { value: new Color(hex) };
  m.userData.inside = inside;
  const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m); // the rail adds its own sway and light
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.insideColor = inside;
    shader.fragmentShader = `uniform vec3 insideColor;\n${shader.fragmentShader}`
      .replace("#include <color_fragment>", `#include <color_fragment>
        bool lined = !gl_FrontFacing && vColor.a > 0.5;
        diffuseColor.a = opacity;
        if (lined) diffuseColor.rgb = insideColor * vColor.rgb;`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n if (lined) roughnessFactor = 0.62;");
  };
  m.customProgramCacheKey = () => `${key()}|lined`;
  m.needsUpdate = true;
}

/** What the colour fades to where the cloth is worn: dark cloth turns to a warm grey, light cloth almost to white. */
export const fadeOf = (hex: string): Color => { const c = new Color(hex), dark = c.r + c.g + c.b < 0.36; return c.lerp(new Color(dark ? "#b7b2aa" : "#e9ece8"), dark ? 0.4 : 0.8); };
/** Fades of a washed denim. They change the plain colour before anything is laid over it, so a photo still replaces them. */
function washOut(m: MeshPhysicalMaterial, hex: string, file: string, anisotropy: number): Promise<void> {
  type Wash = { washMap: { value: Texture | null }; washTo: { value: Color } };
  let u = m.userData.wash as Wash | undefined;
  if (!u) {
    const own: Wash = u = { washMap: { value: noWash() }, washTo: { value: new Color() } };
    m.userData.wash = own;
    const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.defines = { ...m.defines, USE_UV1: "" }; // three then declares the attribute itself
    m.onBeforeCompile = (s, gl) => {
      before(s, gl);
      Object.assign(s.uniforms, own);
      s.vertexShader = `varying vec2 vWash;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\n vWash = uv1;");
      s.fragmentShader = `uniform sampler2D washMap; uniform vec3 washTo; varying vec2 vWash;\n${s.fragmentShader}`
        .replace("#include <map_fragment>", "vec2 worn = vWash.x < 0.0 ? vec2(0.0) : texture2D(washMap, vWash).rg;\n diffuseColor.rgb = mix(diffuseColor.rgb, washTo, worn.r) * (1.0 - 0.8 * worn.g);\n#include <map_fragment>");
    };
    m.customProgramCacheKey = () => `${key()}|wash`;
    m.needsUpdate = true;
  }
  u.washTo.value.copy(fadeOf(hex));
  const to = u;
  return washMap(file, anisotropy).then((t) => { if (t) to.washMap.value = t; });
}
let none: DataTexture | null = null;
function noWash(): DataTexture {
  if (!none) { none = new DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; }
  return none;
}
function washMap(file: string, anisotropy: number): Promise<Texture | null> {
  const url = `/assets/garments/${file}`;
  let p = textures.get(url);
  if (!p) textures.set(url, p = images.loadAsync(url).then((t) => { t.flipY = false; t.anisotropy = anisotropy; return t; }, () => null));
  return p;
}

/** The thread of a pinstripe: lighter than dark cloth, darker than light cloth. */
export const stripeOf = (hex: string): Color => { const c = new Color(hex), light = c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.6; return c.lerp(new Color(light ? "#3c3f46" : "#d9d5cb"), light ? 0.5 : 0.45); };
/** Metres between two stripes, and the width of one. */
const STRIPE = { gap: 0.016, width: 0.0014 };
/** Drawn by the shader, not by the fabric map: a map can only darken the colour, and black cloth needs a lighter thread that stays visible from afar. */
function pinstripe(m: MeshPhysicalMaterial, hex: string | null): void {
  type Stripe = { stripeTo: { value: Color }; stripeOn: { value: number } };
  let u = m.userData.stripe as Stripe | undefined;
  if (!u) {
    if (!hex) return;
    const own: Stripe = u = { stripeTo: { value: new Color() }, stripeOn: { value: 1 } };
    m.userData.stripe = own;
    const before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (s, gl) => {
      before(s, gl);
      Object.assign(s.uniforms, own);
      s.vertexShader = `varying float vStripe;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>\n vStripe = uv.x / ${STRIPE.gap.toFixed(4)};`);
      s.fragmentShader = `uniform vec3 stripeTo; uniform float stripeOn; varying float vStripe;\n${s.fragmentShader}`
        .replace("#include <map_fragment>", `float across = max(fwidth(vStripe), 0.0001), thread = max(${(STRIPE.width / STRIPE.gap / 2).toFixed(4)}, across * 0.5);
          float stripe = (1.0 - smoothstep(thread, thread + across, abs(fract(vStripe) - 0.5))) * sqrt(${(STRIPE.width / STRIPE.gap / 2).toFixed(4)} / thread);
          diffuseColor.rgb = mix(diffuseColor.rgb, stripeTo * vColor.rgb, stripe * stripeOn);\n#include <map_fragment>`);
    };
    m.customProgramCacheKey = () => `${key()}|stripe`;
    m.needsUpdate = true;
  }
  u.stripeOn.value = hex ? 1 : 0;
  if (hex) u.stripeTo.value.copy(stripeOf(hex));
}

/** Colour applies at once; fabric maps follow when they have loaded. A missing map leaves a plain surface. */
export async function dressMaterial(m: MeshPhysicalMaterial, look: Look, anisotropy: number): Promise<void> {
  const f = FABRICS[look.fabric];
  m.color.set(look.hex); m.roughness = look.rough ?? f.rough; m.metalness = look.metal ?? f.metal ?? 0; m.clearcoat = look.coat ?? f.coat ?? 0; m.clearcoatRoughness = 0.45;
  // Threads scatter light instead of mirroring it: with the full reflection of a smooth surface the white studio lies over dark and saturated cloth like dust.
  m.specularIntensity = MATTE.has(look.fabric) ? 0.3 : 1;
  m.sheen = f.sheen ?? 0; m.sheenRoughness = 0.8; m.sheenColor.set(look.hex).lerp(new Color("#ffffff"), 0.06);
  m.userData.fabric = look.fabric;
  if (look.inside) lineInside(m, look.inside);
  const washed = look.wash ? washOut(m, look.hex, look.wash, anisotropy) : undefined;
  if (look.opacity !== undefined && look.opacity < 1) { m.transparent = true; m.depthWrite = false; m.userData.glass = look.opacity; m.opacity = look.opacity; }
  if (m.name === "stitch") return;
  pinstripe(m, look.fabric === "pinstripe" ? look.hex : null);
  if (f.plain) {
    if (m.map || m.normalMap || m.roughnessMap) { m.map = m.normalMap = m.roughnessMap = null; m.needsUpdate = true; }
    return;
  }
  const [normal, rough, albedo] = await Promise.all((["normal", "rough", "albedo"] as const).map((k) => fabricMap(look.fabric, k, anisotropy)));
  if (m.userData.fabric !== look.fabric) return; // changed again while loading
  const recompile = !m.normalMap !== !normal || !m.roughnessMap !== !rough || !m.map !== !albedo;
  m.normalMap = normal; m.normalScale.setScalar(f.normal); m.roughnessMap = rough; m.map = albedo;
  if (rough) m.roughness = (look.rough ?? f.rough) / (f.mean ?? 1);
  if (recompile) m.needsUpdate = true;
  await washed;
}
