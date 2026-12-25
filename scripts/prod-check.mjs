// node scripts/heavy.mjs cpu -- node scripts/prod-check.mjs build     copies the app to .prod and builds it there; `next dev` stays untouched
// node scripts/prod-check.mjs start [port]                            serves that build with its own data folder (default port 3100)
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, ".."), out = join(root, ".prod"), next = join(root, "node_modules/next/dist/bin/next"), [what, port = "3100"] = process.argv.slice(2);
const run = (args, env = {}) => process.exit(spawnSync(process.execPath, [next, ...args], { cwd: out, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env } }).status ?? 1);
if (what === "build") {
  mkdirSync(out, { recursive: true });
  for (const f of ["src", "public", "supabase"]) rmSync(join(out, f), { recursive: true, force: true });
  for (const f of ["src", "public", "supabase", "next.config.ts", "tsconfig.json", "next-env.d.ts", "package.json"]) if (existsSync(join(root, f))) cpSync(join(root, f), join(out, f), { recursive: true });
  // Someone is always in the middle of an edit. Types are checked by `npm run typecheck`, not here.
  const config = join(out, "next.config.ts"), text = readFileSync(config, "utf8");
  writeFileSync(config, text.replace("const nextConfig: NextConfig = {", "const nextConfig: NextConfig = {\n  typescript: { ignoreBuildErrors: true },"));
  run(["build"]);
} else if (what === "start") run(["start", "-p", port], { APP_SECRET: randomBytes(32).toString("hex"), FORME_LOCAL_BACKEND: "1", FORME_DATA_DIR: join(out, ".data") });
else { console.error("usage: prod-check.mjs build | start [port]"); process.exit(2); }
