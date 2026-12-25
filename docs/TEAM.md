# FORME team rules

Product spec: `docs/SPEC.md`. Types: `src/contracts/index.ts`. 3D assets: `docs/ASSET_CONTRACT.md`. Reference images: `docs/reference/1..4.png`.
Design reference repo is cloned at `<scratchpad>/ref/t` (screenshots in `<App>/Docs/*.png`). MIT: principles only, no ported code.

## Ownership (write only here; read anywhere)
| Agent | Files |
|---|---|
| 1 architect | `src/contracts`, `src/state`, `src/lib` (not subfolders owned below), `src/data` (looks, seeds), root configs, `docs/ARCHITECTURE.md`, `TASKS.md`, `PROJECT_STATUS.md` |
| 2 creative | `src/styles`, `src/app/globals.css`, `src/app/fonts`, `src/components/brand`, `src/components/poster`, `docs/DESIGN.md` |
| 3 frontend | `src/app/**` pages and layout (not `api`), `src/components/{shell,studio,closet,discover,lookbook,profile,ui}`, PWA files in `public/` |
| 4 3D | `src/three` (not `garments/`), `src/components/stage`, `pipeline/src/body*`, `public/assets/{body,env}` |
| 5 garments | `pipeline/src/garments*`, `pipeline/src/fabric*`, `src/three/garments`, `public/assets/{garments,fabrics,thumbs}` |
| 6 AI | `src/ai`, `src/app/api/ai`, `src/app/api/import`, `src/components/{import,stylist}` |
| 7 backend | `src/server`, `src/app/api/**` except ai and import, `supabase/`, `.env.example`, `src/lib/sync` |
| 8 motion | `src/motion`, `src/components/{breakdown,wheel,sheet}` |
| 9 security | `src/server/security`, `src/proxy.ts`, `tests/security`, `docs/SECURITY.md`, `docs/PERFORMANCE.md` |
| 10 QA | `tests/{e2e,visual}`, `playwright.config.ts`, `screens/`, `docs/QA.md` |

Need a change in someone else's files? SendMessage the owner by name with the exact request. Report blockers to `main`.

## Machine rules (16 GB RAM, about 1 to 3 GB free)
- One dev server, started by `main`, on http://localhost:3000. Do not start another or restart it. If it is down, message main.
- Blender, Playwright and any browser: `node scripts/heavy.mjs gpu -- <cmd>`. tsc, eslint, vitest, next build: `node scripts/heavy.mjs cpu -- <cmd>`. Close browsers when done. Never run either without the lock.
- Only QA runs the complete test suite or `next build`. Others run their own tests and targeted checks.
- Do not `npm install`; ask architect, who installs one at a time.
- Do not kill processes you did not start. No git commits. Do not write outside `~/forme` except your scratchpad.
- Never put the user's name, email or paths in requests, headers or shipped files.

## Quality rules
- Next 16.5 differs from older versions: read `node_modules/next/dist/docs/` before using an API.
- Never fake: no invented progress, prices, engagement, AI results, listings. Missing key means a truthful message plus a working manual or local path.
- Visual rules: spec sections 03 and 04. No sparkles, gradients, glass, pills, card grids, uppercase controls. Garments and mannequin carry the interest.
- Strict TypeScript, no `any`. Files small and readable. Put a real test on non-trivial logic.
- Mannequin and garment visuals stay non-sexual: faceless, smooth, no anatomical detail.
- Look at what you make. Render or screenshot it, compare with the references, fix, repeat.
- Finish with a report under 250 words: done and verified (how), partial, blocked, requests for others.

## Restart (25 Dec, 14:55)
The first ten agents were cut off after about five minutes. Their files are on disk, unfinished and untested: read what exists in your area, keep what is good, finish it.
Your full brief is `docs/briefs/<your number>.md`. Agent names and ids mentioned in chat before this point no longer exist.
Group A runs now: 1 architect, 2 creative, 3 frontend, 4 3D, 5 garments. Group B (6 AI, 7 backend, 8 motion, 9 security, 10 QA) starts once the dressed mannequin shows in the studio.
Until B starts: do not wait for them. Leave a clear import seam and a note in `docs/HANDOFF.md` (append only, one line per item, `for <agent>: ...`).

**First milestone, above everything else: `/` shows the faceless mannequin wearing look 001 in the studio.** Go for a thin working path first, then quality. Usage is limited, so save work to disk often, keep files runnable, and keep messages and re-reading short.

## Second restart (25 Dec, 16:10)
The previous agents were cut off by an account change. All files are on disk. `docs/resume/<your part>.md` says where your predecessor stopped; older ids in any document are dead.
Read in this order: this file, your resume note, IMPLEMENTATION_PLAN.md, docs/MY_WARDROBE_PLAN.md, `for <you>` lines in docs/HANDOFF.md. Open the long specs only for the sections you need.
heavy.mjs is first come, first served; `cpu` has a second place when at least 2.5 GB is free, `gpu` when 3.2 GB is free. Browser jobs are stopped after 5 minutes (exit 124): run Playwright with `-g` or one short file, never a whole suite. Put any `timeout` after the `--`. GPU jobs stay under about two minutes. One or two GPU jobs per agent at a time, because everyone waits in the same line.
Create a new file before importing it: the shared dev server must always compile. Save often and leave files runnable; another cut-off is possible.
Extra owners: 4b interior `src/three/closet`; 5b hard goods `pipeline/src/goods_*`, `garments_shoes.py`; 7 also owns `src/components/{account,discover}` and the pages under `src/app/{auth,discover,shared,moderation,u}`; 3 also owns `src/components/{my-wardrobe,rotation,lookbook,photoshoot,planning}`.

## Addresses (SendMessage `to`, ids only)
architect a31f43cb3a48820c5 · frontend a89e3f7fc5f4be8d7 · 3D a9686fd9e67e95daf · interior 4b ad5bf46ddc53df5ed · garments abfcc648c03079d44
hard goods 5b afa94514bfbe93174 · AI aa052e8d366ef58a7 · backend a7f432b9b56ff18e6 · motion a7bbd5c314daa2a19 · QA a67285c3718ea826f · lead `main`
creative a08b8e3122db9ea16 (working on Shop to Closet screens and visual review) · security (9) rests until there is something to review; write to `main`.

## Shop to Closet (25 Dec, 16:20)
New user brief `docs/SPEC_SHOP_TO_CLOSET.md`; decisions, contracts and owners in `docs/SHOP_TO_CLOSET_PLAN.md`. Finish what you have in hand first. Creative (2) now also owns `src/components/shop` and `src/app/shop`; AI `src/ai/shop`; backend `src/server/shop`; architect `src/lib/shop`, `src/lib/sizing.ts`, `src/state/shop.ts`.

## Waves (25 Dec, 23:30)
All agents stopped at 16:31 at the account's usage limit; files are intact. To make it last we work in waves, with the same agents and ids.
- **Wave 1, now:** architect, frontend, 3D, interior, garments, hard goods. Goal: the user opens My Wardrobe, opens a drawer, saves the test closet, wears pieces, reloads, runs Fit Check (docs/FIT_CHECK.md).
- **Wave 2, when that works:** AI, backend, motion, creative, security, QA. `main` starts them. Leave them a line in docs/HANDOFF.md, do not message them: a message would start them early.
Save tokens: short messages, no polling, read only what you need, one screenshot when it answers a question. Keep `npx tsc --noEmit` clean in your own files; never leave an import of a missing file overnight.
- **Added to wave 1 (23:45):** AI, for docs/TRY_ON_PLAN.md. That plan ranks beside the drawer path and above the rest of the catalogue.
- **Added to wave 1 (23:55):** performance (9), lead of docs/PERFORMANCE_PLAN.md. Everyone: read its Decisions before writing code that runs per frame, loads assets or handles photos. A feature over budget is not finished.

## 26 Dec, 00:05: one rack
The user removed drawers, shelves, cabinets and folded clothes. `docs/RACK_PLAN.md` leads for the wardrobe. Interior (4b) now owns `src/three/wardrobe`. Delete nothing: there is no version history.
