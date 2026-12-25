# FORME performance

Status: budgets set, production baseline taken on 25 Dec 2026. Owner: agent 9.

## Budgets
Reference machine: AMD Radeon 760M integrated graphics, 16 GB shared RAM, 1440 x 900 at DPR 1. One "scene pass" is one trip over the scene; each light sample needs three (key shadow, sky shadow, picture).

| What | Budget |
|---|---|
| Frame time while turning, dragging a measurement or the rail | p95 16.7 ms or less, no frame over 50 ms |
| Idle | 0 draw calls |
| CPU work per body change, all worn garments together | 6 ms |
| First dressed mannequin, warm cache | 1.5 s; cold on a 20 Mbit/s line 4 s |
| JavaScript for `/`, compressed, production build | 450 kB, of which three.js about 200 kB |
| 3D files for the first look | 3 MB (body 0.5 MB, five pieces) |
| One garment file | 500 kB sent, 25k triangles, 4 draw calls (shoes: 20k, 4) |
| Dressed figure | 120k triangles and 30 draw calls per scene pass |
| GPU buffers and textures, studio | 150 MB |
| Memory after 30 garment changes, or 10 rounds through all routes | within 10% of the value after the first round |

### Many garments at once
| What | Budget |
|---|---|
| Wardrobe rail | 250k triangles and 60 draw calls per scene pass, whatever the number of garments owned |
| Look Rotation | 250k triangles and 60 draw calls per scene pass, whatever the number of looks |
| Loading | only the focused item and two on each side; the rest when the browser is idle, never more than 9 garments decoded at a time |

How to stay inside:
- **Second detail level.** Each garment part ships a second index buffer (meshopt simplify, about 25% of the triangles, same vertices, so binding, morphs and normals are shared). Use it for everything that is not worn or focused.
- **Rail.** Mount only what is on screen plus one at each end. Merge the parts of an unfocused garment that share a fabric. Unfocused pieces cast into the sky shadow only.
- **Look Rotation.** Only the front look is a live figure. A neighbour is that figure rendered once to a transparent 512 x 1024 texture (16 light samples) and drawn as one card. Keep at most 7 cards, reuse them, and swap to the live figure when a look comes within half a step of the front.
- **While moving** one light sample is enough. Averaging starts when things stand still.

## Production baseline, 25 Dec 2026, 23:38 to 23:55
`next build` served by `scripts/prod-check.mjs` on the reference machine, Chromium with Direct3D 11, five worn pieces, other agents working at the same time. No phone has been measured yet.

| Page and condition | Median | p95 | Worst | Budget |
|---|---|---|---|---|
| `/` turning, 1440 x 900, DPR 1 | 11.9 ms | 18.1 ms | 24.8 ms | slightly over |
| `/` turning, 1440 x 900, DPR 2 | 18.1 ms | 30.4 ms | 60.6 ms | over |
| `/` settling after loading, DPR 2 | 18.4 ms | 66.7 ms | 109 ms | over |
| `/` still, every condition | | | | 0 draws, met |
| `/body` changing a measurement, DPR 1 | 84.9 to 102.9 ms | 133 ms | 188 to 249 ms | far over, two runs |
| `/body` the same, 390 x 844, DPR 3, processor slowed 4 times (emulated) | 449 ms | 642 ms | 994 ms | far over |
| `/body` turning, the same emulation | 78.7 ms | 109 ms | 164 ms | far over |

- JavaScript for `/`: 601 kB sent, budget 450. Fonts 200 kB.
- First dressed mannequin: 5.9 to 7.2 s on a new visit, 3.0 s on the second page; emulated phone 15.6 s. Budget 1.5 and 4 s.
- Six rounds through the navigation: heap 17.1 to 18.1 MB, buffers 8.94 to 9.02 MB, textures 40 throughout. Within 10%, met.
- Changing a measurement, share of the processor time: `shapeAll` with `settle` built into it 13.4 s, `clothDisplacement` 5.4 s, `weldedNormals` 3.4 s, reading vertices for boxes on the page (`screenBounds`) about 4 s, of about 35 s. `settle` is new since the development table below, where p95 was 43 ms.
- Not valid and left out: turning on `/` in the emulated phone. The drag did not reach the mannequin.

### /device-check in an emulated phone
390 x 844, DPR 3, this computer's processor and graphics, not a phone:

| Check | Result |
|---|---|
| Turning 60 s | p95 18.2 ms; first 10 s 18.4, last 10 s 24.2 |
| Changing clothes, 20 times | p95 42.6 ms, one frame of 2.5 s; median 162 ms for a new piece, 63 ms for a known one, slowest 1.4 s |
| Changing the body | p95 91.2 ms |
| Six drawers, empty | p95 12.4 ms |
| 100 pieces on the rail | p95 30.5 ms, one frame of 285 ms |
| Picture of 2048 x 2560 | 10.6 s |
| Graphics context lost and given back | same picture after 2.2 s |
| Graphics memory, counted from the calls that reserve it | 202 to 242 MB, 265 MB at most, 494 MB while saving the picture. The working target for phones is 150 MB |

## Earlier: development build, 25 Dec 2026, afternoon
Development build, reference machine, Chromium with Direct3D 11, 1440 x 900, other agents working on the same computer. Only a production build on a quiet machine can confirm a budget.

| Page and condition | Median | p95 | Worst | Per frame | Budget |
|---|---|---|---|---|---|
| `/` turning, DPR 1 | 13.0 ms | 18.4 ms | 54.5 ms | 89 draws, 790k triangles | slightly over |
| `/` settling after loading, DPR 1 | 6.1 ms | 30.2 ms | 36.6 ms | | over at the start |
| `/` still | | | | 0 draws | met |
| `/` turning, DPR 2 (5.2 megapixels), before the pixel cap | 24.2 ms | 36.2 ms | 60.1 ms | 39 draws, 345k triangles | over |
| `/` settling, DPR 2, before the adaptive sample count | 72.2 ms | 78.9 ms | 85.1 ms | 127 draws, 1.14M triangles | over |
| `/body`, a measurement changed 60 times in a row, tee and sneakers | 30.3 ms | 43.4 ms | 200 ms | 39 draws, 351k triangles | over |
<!-- more rows -->

- First dressed mannequin: 2.0 to 7.0 s, development server, warm and cold mixed. Not comparable with the budget.
- Garment changes: 30 switches between wardrobe categories left the heap at 22.8, 23.0 and 23.1 MB (after 10, 20 and 30), GPU buffers at 7.7 MB, textures at 33. Only four garments existed, so this is not yet the test with 30 garments.
- 3D files for the first look, as sent: body 507 kB, tee 482 kB, sneakers 366 kB.

### Binding garments to a new body, by itself
Node, real files, milliseconds per body change:

| Garment | Vertices | Triangles | Following the body | Shape | Normals |
|---|---|---|---|---|---|
| tee-heavyweight | 14.0k | 25.8k | 3.39 | 0.11 | 1.90 |
| wide-denim | 15.6k | 26.1k | 2.76 | 0.13 | 1.55 |

**No Rust or WASM.** Most of the time goes to 14 rounds of smoothing. Smoothing is linear, so it can be done once per body morph and added up by weight. Tried side by side on the busy machine, 20 active morphs took 1.3 ms instead of 6.8 ms for the tee, and 1.3 ms instead of 5.0 ms for the denim, with a difference below 0.00001 mm. It costs about 6 MB per garment. A better method beats a faster language here, so WASM is reconsidered only if a profile still shows binding over 6 ms afterwards.

## How it is measured
`node scripts/heavy.mjs gpu -- node tests/security/browser-probe.mjs home` opens the running app in Chromium with the real graphics driver. It wraps the WebGL functions, so draw calls, triangles, buffer bytes and textures are counted, not estimated. `SIZE`, `DPR`, `THROTTLE` (CPU slowdown), `WARDROBE`, `LOOKS` and `TOUR` (rounds through the navigation) change the conditions. On `/body` it also records which functions use the processor. Memory after a round counts only when no full page load happened in between (`loads` stays 0). Development builds carry far more JavaScript than production, so script weight counts only from `next build`.

Production build beside the running `next dev`: `node scripts/heavy.mjs cpu -- node scripts/prod-check.mjs build`, then `node scripts/prod-check.mjs start 3100` (own copy in `.prod`, own data folder), then `FORME_URL=http://localhost:3100` for the probe. Types are not checked by this build.
