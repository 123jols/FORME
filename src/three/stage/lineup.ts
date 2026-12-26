import {
  CustomBlending, Group, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, RGBAFormat,
  ShaderMaterial, WebGLRenderTarget, type WebGLRenderer,
} from "three";
import { beat, lookPose } from "@/motion/wardrobe";
import type { StageFigure } from "../types";
import { Film } from "./film";

/** Picture of one dressed figure, metres and pixels. */
export const CARD = { width: 1.3, height: 2.2, below: 0.12, px: 608, py: 1024, samples: 40 } as const;
/** Pictures kept. More than are ever in sight, so going back is instant. */
const KEEP = 9;

interface Card { key: string; look: string; picture: WebGLRenderTarget; mesh: Mesh<PlaneGeometry, ShaderMaterial>; shown: number; used: number }

function cardMaterial(picture: WebGLRenderTarget): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { map: { value: picture.texture }, blur: { value: 0 }, show: { value: 0 }, spin: { value: 0 } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D map; uniform float blur, show, spin; varying vec2 vUv;
      void main() {
        // Blur is a disc in texels, turned a little in every exposure so that the average is smooth.
        vec4 c = vec4(0.0); float turn = spin + 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float lod = log2(max(1.0, blur * 0.6));
        for (int i = 0; i < 12; i ++) {
          float f = float(i), a = f * 2.3999632 + turn; vec2 o = vec2(cos(a), sin(a)) * sqrt((f + 0.5) / 12.0) * blur;
          c += textureLod(map, vUv + o / vec2(${CARD.px}.0, ${CARD.py}.0), lod);
        }
        vec2 edge = smoothstep(vec2(0.0), vec2(0.16, 0.04), vUv) * smoothstep(vec2(0.0), vec2(0.16, 0.02), 1.0 - vUv);
        gl_FragColor = c / 12.0 * show * edge.x * edge.y;
      }`,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneMinusSrcAlphaFactor,
  });
}

/** The shared choreography, with the depths of DESIGN.md: 1.6 m to the first neighbour. */
export const linePose = (d: number) => { const p = lookPose(d); return { ...p, z: p.z * 2.25 }; };

/** Look Rotation: neighbours are pictures of dressed figures, taken once each. The look in front is the live figure as soon as it stands still. */
export class LineUp {
  readonly group = new Group();
  index = 0;
  looks: readonly StageFigure[] = [];
  /** The look the live figure wears, once it is dressed. */ live: string | null = null;
  private scenery = "";
  private readonly cards = new Map<string, Card>();
  private film: Film | null = null;
  private clock = 0;
  private keys = new Map<string, string>();

  constructor(private readonly gl: WebGLRenderer) { this.group.visible = false; }

  /** scenery: everything besides the look itself that changes the picture. */
  set(looks: readonly StageFigure[], scenery: string): void {
    if (looks !== this.looks || scenery !== this.scenery) this.keys = new Map(looks.map((l) => [l.id, JSON.stringify([l.items, l.pose, l.measurements, l.model, l.finish, scenery])]));
    this.looks = looks; this.scenery = scenery; this.group.visible = looks.length > 0;
  }
  get front(): StageFigure | undefined { return this.looks[Math.min(this.looks.length - 1, Math.max(0, Math.round(this.index)))]; }
  get still(): boolean { return Math.abs(this.index - Math.round(this.index)) < 1e-3; }

  /** The nearest look in sight without a picture. */
  next(): StageFigure | null {
    let best: StageFigure | null = null, near = Infinity;
    this.looks.forEach((l, i) => {
      const d = Math.abs(i - this.index);
      if (d < near && lookPose(i - this.index).visible && this.cards.get(l.id)?.key !== this.keys.get(l.id)) { best = l; near = d; }
    });
    return best;
  }
  /** The film that the next picture is taken on. */
  roll(): Film { this.film ??= new Film(this.gl, CARD.px, CARD.py); return this.film; }

  /** Keeps the finished film as the picture of a look. */
  keep(look: StageFigure): void {
    let card = this.cards.get(look.id);
    if (!card) {
      const old = this.cards.size >= KEEP ? [...this.cards.values()].filter((c) => !c.mesh.visible).sort((a, b) => a.used - b.used)[0] : undefined;
      if (old) { this.cards.delete(old.look); card = old; card.look = look.id; card.shown = 0; } else {
        const picture = new WebGLRenderTarget(CARD.px, CARD.py, {
          type: HalfFloatType, format: RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter,
        });
        const mesh = new Mesh(new PlaneGeometry(CARD.width, CARD.height), cardMaterial(picture));
        mesh.frustumCulled = false; this.group.add(mesh);
        card = { key: "", look: look.id, picture, mesh, shown: 0, used: 0 };
      }
      this.cards.set(look.id, card);
    }
    this.roll().copy(card.picture);
    card.key = this.keys.get(look.id) ?? "";
  }

  /** Puts every picture in its place. Returns whether something still fades in.
   *  away: camera distance. right: where the information column begins, half: half the width of the picture, metres at the front look. */
  place(dt: number, away: number, right: number, half: number, sample: number, reduced: boolean): boolean {
    this.clock++;
    this.pinch(away, half);
    let moving = false;
    for (const c of this.cards.values()) c.mesh.visible = false;
    this.looks.forEach((l, i) => {
      const c = this.cards.get(l.id), p = this.stand(i - this.index);
      if (!c || !p.visible || (this.live === l.id && this.still)) { if (c && this.live === l.id) c.shown = 1; return; }
      c.used = this.clock;
      if (c.shown < 1) { c.shown = reduced ? 1 : Math.min(1, c.shown + dt / 0.3); moving = moving || c.shown < 1; }
      const u = c.mesh.material.uniforms;
      // Blur in the specification is given for a canvas 900 pixels high.
      c.mesh.visible = true; // Gone before it would stand behind the text.
      const clear = 1 - beat((p.x * away) / (away - p.z) + 0.34, right - 0.2, right);
      u.show.value = (1 - p.fade) * c.shown * clear; u.blur.value = p.blur * 7; u.spin.value = sample * 2.4;
      c.mesh.position.set(p.x, CARD.height / 2 - CARD.below, p.z); c.mesh.renderOrder = 10 + p.z;
    });
    return moving;
  }
  /** On a narrow screen the first neighbours come closer, so that the edge of the screen cuts them in half. */
  private pinch(away: number, half: number): void { const p = linePose(1); this.squeeze = Math.min(1, half / ((p.x * away) / (away - p.z))); }
  private squeeze = 1;
  /** Where the look that is `d` places from the front stands. */
  stand(d: number): ReturnType<typeof linePose> { const p = linePose(d); return { ...p, x: p.x * this.squeeze }; }
  /** The pictures are gone from the graphics chip: take them again. */
  retake(): void { for (const c of this.cards.values()) c.key = ""; this.group.visible = false; }
  has(id: string): boolean { return this.cards.has(id); }

  /** Lets go of everything when the rotation closes. */
  clear(): void {
    for (const c of this.cards.values()) { c.mesh.removeFromParent(); c.mesh.geometry.dispose(); c.mesh.material.dispose(); c.picture.dispose(); }
    this.cards.clear(); this.film?.dispose(); this.film = null; this.looks = []; this.live = null; this.group.visible = false;
  }
}
