import {
  Color, FloatType, HalfFloatType, LinearFilter, Mesh, NearestFilter, NoBlending, OrthographicCamera, PlaneGeometry, RGBAFormat, Scene,
  ShaderMaterial, UnsignedByteType, WebGLRenderTarget, type WebGLRenderer,
} from "three";

/** What is seen where nothing stands. opacity: 1 opaque, 0 transparent. */
export interface Backdrop { color: Color; opacity: number }

const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const pass = (uniforms: ShaderMaterial["uniforms"], fragmentShader: string) =>
  new ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false });

/**
 * Averages many slightly different renders (light and pixel position move a little each time) and develops the result.
 * Tone curve: straight up to 0.8, then a soft shoulder that keeps hue, so garment colours stay what the swatch says.
 */
export class Film {
  readonly frame: WebGLRenderTarget;
  count = 0;
  private sums: WebGLRenderTarget[];
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly add = pass({ a: { value: null }, b: { value: null }, k: { value: 1 } },
    `uniform sampler2D a, b; uniform float k; varying vec2 vUv;
    void main() {
      // One broken pixel (not a number) would spread through the average and the blur, so it is left out.
      vec4 now = texture2D(b, vUv), sum = k < 1.0 ? texture2D(a, vUv) : vec4(0.0);
      if (!(dot(now, now) < 1e8)) now = dot(sum, sum) < 1e8 ? sum : vec4(0.0);
      gl_FragColor = k < 1.0 ? mix(sum, min(now, vec4(24.0)), k) : min(now, vec4(24.0));
    }`);
  private readonly develop = pass({ map: { value: null }, bg: { value: new Color() }, solid: { value: 1 } }, `
    uniform sampler2D map; uniform vec3 bg; uniform float solid; varying vec2 vUv;
    vec3 tone(vec3 c) {
      float p = max(c.r, max(c.g, c.b)); const float s = 0.8;
      if (p < s) return c;
      float d = 1.0 - s, q = 1.0 - d * d / (p + d - s);
      c *= q / p;
      return mix(c, vec3(q), 1.0 - 1.0 / (0.12 * (p - q) + 1.0));
    }
    vec3 encode(vec3 c) { return mix(1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
    float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec4 t = texture2D(map, vUv);
      // Studio paper is stored with alpha 0: its colours are already what the eye should see.
      vec3 fig = mix(t.rgb, tone(t.rgb), clamp(t.a, 0.0, 1.0));
      float a = mix(t.a, 1.0, solid);
      vec3 c = fig + bg * (1.0 - t.a) * solid;
      c = encode(a > 0.0 ? c / a : c) + (noise(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(c, a);
    }`);

  constructor(private readonly gl: WebGLRenderer, width: number, height: number, samples = 4) {
    const type = gl.extensions.has("EXT_color_buffer_float") ? FloatType : HalfFloatType;
    // Read between pixels while a smaller picture is stretched over a moving view.
    const smooth = type === HalfFloatType || gl.extensions.has("OES_texture_float_linear") ? LinearFilter : NearestFilter;
    this.frame = new WebGLRenderTarget(width, height, { type: HalfFloatType, format: RGBAFormat, samples, minFilter: LinearFilter, magFilter: LinearFilter });
    this.sums = [0, 1].map(() => new WebGLRenderTarget(width, height, { type, format: RGBAFormat, depthBuffer: false, minFilter: smooth, magFilter: smooth }));
    this.quad.frustumCulled = false; this.scene.add(this.quad);
  }
  get width(): number { return this.frame.width; }
  get height(): number { return this.frame.height; }
  resize(w: number, h: number): void { for (const t of [this.frame, ...this.sums]) t.setSize(w, h); this.count = 0; }

  private draw(m: ShaderMaterial, to: WebGLRenderTarget | null): void {
    this.quad.material = m; this.gl.setRenderTarget(to); this.gl.render(this.scene, this.camera);
  }
  /** Adds what is in `frame` to the average. */
  expose(): void {
    const u = this.add.uniforms, [from, to] = this.sums;
    u.a.value = from.texture; u.b.value = this.frame.texture; u.k.value = 1 / (this.count + 1);
    this.draw(this.add, to);
    this.sums = [to, from]; this.count++;
  }
  print(to: WebGLRenderTarget | null, back: Backdrop): void {
    const u = this.develop.uniforms;
    u.map.value = this.sums[0].texture; u.bg.value = back.color; u.solid.value = back.opacity;
    this.draw(this.develop, to);
  }
  /** The average as it is, light not yet developed. Starts the film afresh. */
  copy(to: WebGLRenderTarget): void {
    const u = this.add.uniforms;
    u.a.value = u.b.value = this.sums[0].texture; u.k.value = 0;
    this.draw(this.add, to); this.gl.setRenderTarget(null); this.count = 0;
  }
  /** Develops into bytes, top row first. */
  read(back: Backdrop): ImageData {
    const w = this.width, h = this.height, rt = new WebGLRenderTarget(w, h, { type: UnsignedByteType, depthBuffer: false });
    this.print(rt, back);
    const px = new Uint8Array(w * h * 4), out = new ImageData(w, h);
    this.gl.readRenderTargetPixels(rt, 0, 0, w, h, px); rt.dispose(); this.gl.setRenderTarget(null);
    for (let y = 0; y < h; y++) out.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    return out;
  }
  /** Pixel offset for sample i, within half a pixel. */
  static jitter(i: number): [number, number] {
    return i === 0 ? [0, 0] : [((i * 0.7548776662) % 1) - 0.5, ((i * 0.569840291) % 1) - 0.5];
  }
  dispose(): void {
    for (const t of [this.frame, ...this.sums]) t.dispose();
    this.add.dispose(); this.develop.dispose(); this.quad.geometry.dispose();
  }
}
