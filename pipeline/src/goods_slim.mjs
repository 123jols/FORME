// node goods_slim.mjs in.json out.json  -- takes triangles out of the parts of a shoe until all together fit the budget; one error limit for all parts, seams stay. Called by goods_core.slim.
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptSimplifier as S } from "meshoptimizer";
await S.ready;
const [src, out] = process.argv.slice(2), { parts, budget } = JSON.parse(readFileSync(src, "utf8"));
const set = parts.map((p) => ({ share: p.share, x: Float32Array.from(p.x), n: Float32Array.from(p.n), t: Uint32Array.from(p.t) }));
const at = (e) => set.map((p) => S.simplifyWithAttributes(p.t, p.x, 3, p.n, 3, [0.0012, 0.0012, 0.0012], null, 0, e * p.share, ["ErrorAbsolute"])[0]);
const count = (r) => r.reduce((n, t) => n + t.length / 3, 0);
let lo = 0, hi = 0.004, best = at(hi);
for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2, r = at(mid); if (count(r) <= budget) { hi = mid; best = r; } else lo = mid; }
console.log(`slim ${count(set.map((p) => p.t))} -> ${count(best)} triangles, error ${(hi * 1000).toFixed(3)} mm`);
writeFileSync(out, JSON.stringify(best.map((t) => Array.from(t))));
