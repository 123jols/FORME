// node scripts/heavy.mjs cpu -- node scripts/pages.mjs     builds the GitHub Pages version into .pages/out; the app itself stays untouched
// GitHub Pages only serves files, so the copy leaves out the API, the proxy, accounts, private links and offline support, and says so.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = join(import.meta.dirname, ".."), out = join(root, ".pages"), base = process.env.PAGES_BASE ?? "/FORME";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ["src", "public", "tsconfig.json", "package.json"]) cpSync(join(root, f), join(out, f), { recursive: true });
const app = (p) => join(out, "src/app", p);
for (const p of ["api", "share", "s", "u", "moderation", "stage-lab", "rack-lab", "shop-lab", "closet-lab"]) rmSync(app(p), { recursive: true, force: true });
rmSync(join(out, "src/proxy.ts"));
rmSync(join(out, "public/sw.js"));

// Next adds the base path to its own links and scripts, not to addresses written in code or data.
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));
const text = [...files(join(out, "src")).filter((f) => /\.(tsx?|css)$/.test(f)), join(out, "public/assets/garments/manifest.json")];
for (const f of text) {
  const old = readFileSync(f, "utf8"), now = old.replace(/(["'`}(])\/(assets|icons|api)\//g, `$1${base}/$2/`);
  if (now !== old) writeFileSync(f, now);
}
/** Stops the build when the source has moved on, instead of publishing something half changed. */
function edit(file, ...changes) {
  let t = readFileSync(join(out, file), "utf8");
  for (const [from, to] of changes) {
    if (!t.includes(from)) throw new Error(`${file} no longer contains: ${from}`);
    t = t.replaceAll(from, to);
  }
  writeFileSync(join(out, file), t);
}
edit("src/app/layout.tsx", ["await connection();", ""], ["export const instant = false;", ""], ['import { connection } from "next/server";', ""]);
edit("src/app/manifest.ts", ["export default function", 'export const dynamic = "force-static";\nexport default function'], ['id: "/"', `id: "${base}/"`], ['start_url: "/"', `start_url: "${base}/"`], [', url: "/', `, url: "${base}/`]);
edit("src/app/manifest.ts", [readFileSync(app("manifest.ts"), "utf8").match(/ {4}share_target: \{[\s\S]*?\n {4}\},\n/)?.[0] ?? "share_target", ""]);
edit("src/components/profile/Settings.tsx", ['window.location.replace("/")', `window.location.replace("${base}/")`]);
edit("src/components/shell/ServiceWorker.tsx", ['process.env.NODE_ENV !== "production"', "true"]);

// Pages are folders on GitHub Pages, so addresses end in a slash there. The app compares them without one.
for (const f of ["profile/Profile", "rack/PasteCatcher", "shell/Nav", "shell/StageHost", "shell/Toaster"]) edit(`src/components/${f}.tsx`, ["= usePathname()", '= usePathname().replace(/(.)\\/$/, "$1")']);

// Plain files in place of the two questions the app asks a server at the start.
const answer = (path, body) => { const f = join(out, "public/api", path); mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, JSON.stringify(body)); };
answer("auth/session", { available: false, reason: "This version on GitHub Pages has no accounts. Everything you make stays in this browser.", user: null });
answer("ai/status", { claude: { available: false, reason: "This version on GitHub Pages has no AI service." } });
writeFileSync(join(out, "public/.nojekyll"), "");
writeFileSync(join(out, "next.config.ts"), `import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  output: "export", trailingSlash: true, basePath: ${JSON.stringify(base)}, images: { unoptimized: true }, devIndicators: false,
  // Types are checked by \`npm run typecheck\`.
  typescript: { ignoreBuildErrors: true },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};
export default nextConfig;
`);
const next = join(root, "node_modules/next/dist/bin/next");
const { status } = spawnSync(process.execPath, [next, "build"], { cwd: out, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } });
if (status !== 0) process.exit(status ?? 1);
// Built on Windows, Next writes "__next.page/__PAGE__.txt" where the browser asks for "__next.page.__PAGE__.txt".
const site = join(out, "out");
for (const f of files(site)) {
  const parts = relative(site, f).split(sep), i = parts.findIndex((p) => p.startsWith("__next."));
  if (i < 0 || i === parts.length - 1) continue;
  const to = join(site, ...parts.slice(0, i), parts.slice(i).join("."));
  if (existsSync(to)) throw new Error(`${to} exists already`);
  renameSync(f, to);
}

// A warning in @huggingface/transformers links to a public gist. GitHub takes the gist's id for a Mistral key and refuses the push, so the link goes.
const id = /https:\/\/gist\.github\.com\/hollance\/[0-9a-f]{32}/g;
for (const f of files(join(site, "_next")).filter((x) => x.endsWith(".js"))) {
  const old = readFileSync(f, "utf8"), now = old.replace(id, "the documentation of the library");
  if (now !== old) writeFileSync(f, now);
}
