import { BufferAttribute, BufferGeometry, Color, Mesh, NoBlending, NormalBlending, PlaneGeometry, ShaderMaterial, ShadowMaterial, Vector4, type WebGLProgramParametersWithUniforms } from "three";

import type { DayLight } from "@/contracts";

/** Colours of the paper from the front edge of the floor, up the curve, to the top of the wall, as they look on screen. */
export type Paper = readonly [front: string, floor: string, curve: string, middle: string, upper: string, top: string];
/** Metres: where the floor starts to rise, the radius of the curve, the height of the wall. */
const BACK = 3.4, CURVE = 2, WALL = 9, FRONT = 40, HALF = 14;
/** Depth of the wall. */ export const WALL_Z = -BACK - CURVE;

function cove(): BufferGeometry {
  const line: [y: number, z: number][] = [[0, FRONT], [0, 3], [0, 1.4], [0, 0], [0, -1.5], [0, -BACK]];
  for (let i = 1; i <= 24; i++) { const a = (i / 24) * (Math.PI / 2); line.push([CURVE * (1 - Math.cos(a)), -BACK - CURVE * Math.sin(a)]); }
  line.push([3.2, -BACK - CURVE], [WALL, -BACK - CURVE]);
  const p: number[] = [], n: number[] = [], ix: number[] = [];
  line.forEach(([y, z], i) => {
    const s = Math.asin(Math.min(1, Math.max(0, (-z - BACK) / CURVE)));
    for (const x of [-HALF, HALF]) { p.push(x, y, z); n.push(0, Math.cos(s), Math.sin(s)); }
    if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3)); g.setIndex(ix);
  return g;
}

const SHADE = `
  uniform float reach, solid, blur, rough, ground; uniform vec3 paper[ 6 ]; uniform vec3 pool; uniform vec4 second; varying vec3 vSpot;
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
  float caught( int light, vec2 off ) {
    vec4 at = vDirectionalShadowCoord[ light ]; at.xy += off * at.w;
    DirectionalLightShadow l = directionalLightShadows[ light ];
    if ( light == 0 ) return 1.0 - getShadow( directionalShadowMap[ 0 ], l.shadowMapSize, l.shadowIntensity, l.shadowBias, l.shadowRadius, at );
    return 1.0 - getShadow( directionalShadowMap[ 1 ], l.shadowMapSize, l.shadowIntensity, l.shadowBias, l.shadowRadius, at );
  }
  #endif
  // The key throws the visible shadow; the dome above darkens where shoes meet the floor.
  float shade() {
    float d = 0.0; vec3 up = viewMatrix[ 1 ].xyz;
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    // Low light grazes the floor and counts for little, which also keeps its long shadows from drawing rays.
    float graze = max( 0.0, dot( directionalLights[ 1 ].direction, up ) ); graze *= graze * graze;
    if ( blur > 0.0 ) {
      // One exposure has to do while the view moves: spread its shadows as widely as the finished average would be.
      float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
      for ( int i = 0; i < 9; i ++ ) {
        float f = float( i ), a = f * 2.3999632 + turn; vec2 o = vec2( cos( a ), sin( a ) ) * sqrt( ( f + 0.5 ) / 9.0 ) * blur;
        // Straight from above it would count far more than its share of the whole dome.
        d += ( 0.16 * caught( 0, o ) + mix( 4.4, 0.9, rough ) * graze * caught( 1, o * mix( 1.5, 3.2, rough ) ) ) / 9.0;
      }
    } else d += 0.16 * caught( 0, vec2( 0.0 ) ) + 4.4 * graze * caught( 1, vec2( 0.0 ) );
    #endif
    vec2 away = vec2( max( 0.0, abs( vSpot.x ) - reach ), vSpot.z );
    return d * ( 1.0 - smoothstep( 0.5, 2.0, length( away ) ) );
  }
  vec3 sheet() {
    float t = vSpot.y > 0.001 ? 2.0 + smoothstep( 0.0, 1.05, vSpot.y ) + smoothstep( 0.9, 2.0, vSpot.y ) + smoothstep( 1.8, 3.4, vSpot.y )
      : 1.0 - smoothstep( 0.0, 2.4, vSpot.z ) + 1.0 - smoothstep( -${BACK.toFixed(1)}, 0.0, vSpot.z );
    vec3 c = paper[ 0 ];
    for ( int i = 1; i < 6; i ++ ) c = mix( c, paper[ i ], clamp( t - float( i - 1 ), 0.0, 1.0 ) );
    vec2 q = vSpot.xy - vec2( 0.0, 1.0 );
    // A second light behind the clothes, wider than high. Where both fall, the stronger one counts.
    vec2 r = ( vSpot.xy - second.xy ) * vec2( 0.8, 1.0 );
    return mix( paper[ 5 ], c + pool * max( exp( -dot( q, q ) / 2.6 ), second.w * exp( -dot( r, r ) / second.z ) ), ground );
  }`;

/** Seamless studio paper, floor and wall in one curve. Its light is in its colours, its shadows are real. */
export class Seamless {
  readonly mesh: Mesh<BufferGeometry, ShadowMaterial>;
  /** How far the line of figures extends to either side, metres. */ readonly reach = { value: 0 };
  /** Width of the shadow's edge while the view moves, in parts of the shadow map. 0: the average of many exposures does it. */ readonly blur = { value: 0 };
  /** 1: a single exposure must look like the finished average. 0: it is one of many. */ readonly rough = { value: 0 };
  /** 0: one plain colour, 1: floor, curve and shadows. */ readonly ground = { value: 1 };
  private readonly beyond: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly solid = { value: 1 };
  private readonly paper = { value: Array.from({ length: 6 }, () => new Color(1, 1, 1)) };
  private readonly pool = { value: new Color(0, 0, 0) };
  /** x, y on the paper, squared width, strength. */ readonly second = { value: new Vector4(0, 1, 3.4, 0) };
  private goal = { paper: this.paper.value.map((c) => c.clone()), pool: new Color(0, 0, 0), shadow: 0.5 };

  constructor() {
    const m = new ShadowMaterial({ transparent: false, depthWrite: false, blending: NoBlending });
    m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
      Object.assign(s.uniforms, { reach: this.reach, blur: this.blur, rough: this.rough, ground: this.ground, solid: this.solid, paper: this.paper, pool: this.pool, second: this.second });
      s.vertexShader = s.vertexShader.replace("void main() {", "varying vec3 vSpot;\nvoid main() {\n vSpot = position;");
      s.fragmentShader = s.fragmentShader.replace("#include <shadowmask_pars_fragment>", SHADE).replace(
        "gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );",
        "float dark = min( 0.9, opacity * ground * shade() ); gl_FragColor = solid > 0.5 ? vec4( sheet() * ( 1.0 - dark ), 0.0 ) : vec4( vec3( 0.0 ), dark );");
    };
    this.mesh = new Mesh(cove(), m);
    // Drawn before everything else and without depth: on a phone the rail hangs lower than the floor, and the paper must not cover it.
    this.mesh.receiveShadow = true; this.mesh.renderOrder = -1;
    // A low picture or a very long lens looks past the front edge of the paper. There it simply goes on.
    this.beyond = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
      uniforms: { ground: this.ground, paper: this.paper }, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false,
      vertexShader: "void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }",
      fragmentShader: "uniform float ground; uniform vec3 paper[ 6 ]; void main() { gl_FragColor = vec4( mix( paper[ 5 ], paper[ 0 ], ground ), 0.0 ); }",
    }));
    this.beyond.frustumCulled = false; this.beyond.renderOrder = -2; this.mesh.add(this.beyond);
  }
  /** Shadow only, over nothing, for transparent pictures. */
  set bare(v: boolean) { this.beyond.visible = !v; this.solid.value = v ? 0 : 1; this.mesh.material.blending = v ? NormalBlending : NoBlending; this.mesh.material.transparent = v; }

  aim(paper: Paper, pool: string | undefined, shadow: number, jump: boolean, day?: DayLight | null): void {
    // The hour also falls on the paper, more gently than on the figure.
    const hour = new Color(1, 1, 1);
    if (day) hour.set(day.skyColor).lerp(new Color(day.keyColor), 0.5).lerp(new Color(1, 1, 1), 0.65).multiplyScalar(Math.min(1, 0.35 + 0.65 * day.sky));
    this.goal = { paper: paper.map((c) => new Color(c).multiply(hour)), pool: new Color(pool ?? "#000000"), shadow };
    if (jump) this.tick(1);
  }
  /** Moves part of the way to the goal. True while it still moves. */
  tick(k: number): boolean {
    const m = this.mesh.material, now = [...this.paper.value, this.pool.value], to = [...this.goal.paper, this.goal.pool];
    let gap = Math.abs(this.goal.shadow - m.opacity);
    now.forEach((c, i) => { gap += Math.abs(c.r - to[i].r) + Math.abs(c.b - to[i].b); });
    const share = gap < 1e-3 ? 1 : k;
    now.forEach((c, i) => c.lerp(to[i], share)); m.opacity += (this.goal.shadow - m.opacity) * share;
    return gap >= 1e-3;
  }
  dispose(): void { this.beyond.geometry.dispose(); this.beyond.material.dispose(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
