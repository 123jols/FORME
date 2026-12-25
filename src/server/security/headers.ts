/** Response headers, as pure functions so that they can be tested without a server. src/proxy.ts applies them. */
export interface HeaderOptions {
  nonce: string;
  /** React and Turbopack need eval in development, never in production. */
  dev: boolean;
  /** The public address is https, so the browser may be told to insist on it. */
  secure: boolean;
  /** Origin of the private image bucket, when accounts use Supabase. */
  mediaOrigin?: string;
}

/** Weather, asked for by the browser with rounded coordinates once the visitor turns it on. */
const WEATHER = ["https://api.open-meteo.com", "https://geocoding-api.open-meteo.com"];
/** Local vision models, downloaded once the visitor agrees. Files redirect to the CDN hosts. */
const MODELS = ["https://huggingface.co", "https://*.hf.co"];

export function contentSecurityPolicy({ nonce, dev, secure, mediaOrigin }: HeaderOptions): string {
  const media = mediaOrigin ? [mediaOrigin] : [];
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // wasm-unsafe-eval compiles WebAssembly only: the mesh decoder and the local vision models.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(dev ? ["'unsafe-eval'"] : [])],
    "script-src-attr": ["'none'"],
    // React writes style attributes and Radix adds a scroll-lock style element without a nonce.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", ...media],
    "media-src": ["'self'", "blob:"],
    "font-src": ["'self'"],
    // The glTF loader fetches embedded textures through blob: and data: addresses.
    "connect-src": ["'self'", "blob:", "data:", ...WEATHER, ...MODELS, ...media],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "frame-src": ["https://www.tiktok.com"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    ...(secure ? { "upgrade-insecure-requests": [] } : {}),
  };
  return Object.entries(directives).map(([name, values]) => [name, ...values].join(" ")).join("; ");
}

/** For /api: nothing an API returns is ever a page, so it may not run, load or be framed. */
export const API_POLICY = "default-src 'none'; frame-ancestors 'none'; sandbox";

export function commonHeaders(secure: boolean): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    // Share links carry a secret token in the path, so other sites only ever learn the origin.
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": 'camera=(self), geolocation=(self), fullscreen=(self "https://www.tiktok.com"), microphone=(), payment=(), usb=(), serial=(), bluetooth=(), hid=(), midi=(), display-capture=(), browsing-topics=()',
    ...(secure ? { "Strict-Transport-Security": "max-age=63072000; includeSubDomains" } : {}),
  };
}
