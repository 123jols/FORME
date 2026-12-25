import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Names that exist only in server code. Any of them in a file sent to browsers means that server code or a key leaked. */
const SERVER_ONLY = [
  "APP_SECRET", "CRON_SECRET", "SUPABASE_SECRET_KEY", "DATABASE_URL", "ANTHROPIC_API_KEY", "app_private.", "auth.local_sessions", "hit_rate_limit",
];
const KEY_SHAPES = [/sk-ant-[\w-]{10,}/, /sb_secret_[\w-]{10,}/, /postgres(?:ql)?:\/\/[^\s"'`]+@/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /[A-Za-z]:\\+Users\\+/];

const root = join(import.meta.dirname, "..", "..");
const built = existsSync(join(root, ".next", "BUILD_ID"));
const files = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)) : []);
const leaks = (paths: string[]) => paths.flatMap((path) => {
  const text = readFileSync(path, "latin1");
  return [...SERVER_ONLY.filter((name) => text.includes(name)), ...KEY_SHAPES.filter((shape) => shape.test(text)).map(String)].map((what) => `${path.slice(root.length)}: ${what}`);
});

describe("what browsers can download", () => {
  // Needs `next build`; development files name every environment variable of the framework itself.
  it.skipIf(!built)("holds no server code or keys in the production scripts", () => {
    const scripts = files(join(root, ".next", "static")).filter((f) => /\.(js|css|map|json)$/.test(f));
    expect(scripts.length).toBeGreaterThan(5);
    expect(leaks(scripts)).toEqual([]);
    expect(scripts.filter((f) => f.endsWith(".map"))).toEqual([]);
  });
  it("holds no keys or personal paths in public files", () => {
    const found = files(join(root, "public"));
    expect(found.length).toBeGreaterThan(5);
    expect(leaks(found)).toEqual([]);
    expect(found.filter((f) => /[\\/]\.|\.(env|pem|key|sql|sqlite|npz|blend)$/i.test(f))).toEqual([]);
  });
});
