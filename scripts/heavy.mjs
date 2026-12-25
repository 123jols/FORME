// node scripts/heavy.mjs <slot> -- <command...>
// Mutex for memory-hungry work: this machine has 16 GB. Slots: gpu (Blender, browsers) and cpu (build, tsc, tests).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, rmSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { freemem } from "node:os";
const [slot, , ...cmd] = process.argv.slice(2);
if (!["gpu", "cpu"].includes(slot) || !cmd.length) { console.error("usage: heavy.mjs gpu|cpu -- cmd"); process.exit(2); }
const root = join(import.meta.dirname, "..", ".locks");
// Each slot has a second place, used only while enough memory is free (Blender and browsers need more).
const places = [slot, `${slot}2`];
const spare = slot === "cpu" ? 2.5e9 : 3.2e9;
// Browser jobs end after 5 minutes so one long test file cannot hold up the line. Blender has no limit.
const limit = slot === "gpu" && !/blender|pipeline/i.test(cmd.join(" ")) ? Number(process.env.HEAVY_LIMIT_S ?? 300) : 0;
let dir = "";
mkdirSync(root, { recursive: true });
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const take = (d) => {
  try { mkdirSync(d); writeFileSync(join(d, "pid"), String(process.pid)); return true; } catch {
    let pid = 0; try { pid = Number(readFileSync(join(d, "pid"), "utf8")); } catch {}
    if (pid && !alive(pid)) rmSync(d, { recursive: true, force: true });
    return false;
  }
};
// First come, first served: one ticket per waiter, named so that it sorts by arrival.
const line = join(root, `${slot}-queue`);
mkdirSync(line, { recursive: true });
const ticket = `${Date.now()}-${process.pid}`;
writeFileSync(join(line, ticket), "");
const leave = () => rmSync(join(line, ticket), { force: true });
process.on("exit", leave);
const ahead = () => readdirSync(line).filter((t) => {
  if (alive(Number(t.split("-")[1]))) return t < ticket;
  rmSync(join(line, t), { force: true });
  return false;
}).length;
let told = false;
while (!dir) {
  const n = ahead();
  if (n && !told) { console.error(`heavy: waiting behind ${n}`); told = true; }
  if (n) { await new Promise((r) => setTimeout(r, 500)); continue; }
  for (const p of places) {
    if (p !== slot && freemem() < spare) continue;
    if (take(join(root, p))) { dir = join(root, p); break; }
  }
  if (!dir) await new Promise((r) => setTimeout(r, 1000));
}
leave();
const free = () => rmSync(dir, { recursive: true, force: true });
const q = (a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
const child = spawn(cmd.map(q).join(" "), { stdio: "inherit", shell: true });
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => { end(); free(); process.exit(1); });
// child.kill() would only end the shell, so end the job's whole tree.
const end = () => { if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(child.pid)]); else child.kill(); };
if (limit) setTimeout(() => { console.error(`heavy: stopped after ${limit} s; split the job into smaller ones`); end(); free(); process.exit(124); }, limit * 1000).unref();
child.on("exit", (c) => { free(); process.exit(c ?? 1); });
