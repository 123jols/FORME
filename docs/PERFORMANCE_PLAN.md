# Mobile performance: plan
Brief: `docs/SPEC_PERFORMANCE.md` (24 sections, 15 stress tests). Budgets and measured numbers stay in `docs/PERFORMANCE.md`; the report for the user becomes `PERFORMANCE_REPORT.md` in the root. A rule for every agent, not a last stage: a feature that misses its budget is not finished. Never win speed by removing a feature, changing the user's artwork, colours or proportions.

## What we have, what is slow (production build, 25 Dec 23:55, numbers in PERFORMANCE.md)
Good: one canvas, no drawing at rest, no growth over six rounds through the app, context loss recovers, geometry packed for size.
Over budget, worst first: changing the body (p95 133 ms, a new step called `settle` is the largest part), graphics memory (202 to 242 MB at phone size, 494 while saving a picture, target 150), changing clothes (single frames over a second), start (5.9 to 7.2 s), DPR 2 turning (p95 30 ms), JavaScript for `/` (601 kB, budget 450).
On disk, not yet connected: governor and resource manager in `src/three/quality`. Works: `/device-check`. Missing: second detail level everywhere, texture compression, bounded photo queue, numbers from real phones.

## Decisions
1. **One governor** `src/three/quality/` decides everything: inner resolution, samples, shadow size, texture size, detail level, reflections, how many garments live. Input: frame times in a sliding window while something moves, long tasks, context loss, texture and triangle counts. Down after about 1 s of trouble, up only after about 10 s of calm and never twice in 30 s; a failed step up is remembered for the session. Order of giving up: samples, reflections, shadow size, inner resolution, distant garments; the worn garment's artwork last. Start value from a short measurement, never from the device name.
2. **Modes** Auto, Performance, Balanced, Ultra; Battery Saver (30 frames a second, no secondary motion) and Data Saver (small textures, no preloading). Existing setting values are migrated.
3. **Do not resize the canvas to save work**, change the inner picture instead: older iOS versions are reported to leak when an on-screen WebGL canvas is resized. Change the canvas only when the layout really changes, debounced.
4. **iPhone memory is the hard limit.** Reports name a 384 MB cap for canvas memory and page reloads at high use. Working target for phones: 150 MB for GPU buffers and textures, one large photo decoded at a time, float targets only where needed, canvases set to 0×0 before release.
5. **Context loss is normal on phones.** Keep the outfit in the store (already so), rebuild the scene from it, show the last still picture meanwhile. Test with WEBGL_lose_context and after backgrounding.
6. **Textures**: KTX2 for fabric maps, with a comparison picture for each kind of cloth. The user's prints and photos are never block-compressed below visible quality: WebP or raw at the needed size, higher in the area of the print.
7. **Detail levels** share the vertices (second index buffer), so body and fit still match. Same for the mannequin.
8. **No live cloth simulation.** Baked folds, morphs and small springs that stop. Fixed time step.
9. **Heavy AI never on the phone's main thread.** Photo work in a worker on a working copy (long side about 1600), one after another, cancellable, with a job id so an old result cannot replace a newer choice. HEIC: the browser's own decoder only; elsewhere a plain message and the way to a JPEG (no libheif: licence and patent questions). The original file is kept untouched.
10. **Realistic pictures are requested, never automatic**, and the studio stays usable meanwhile.
11. **Exports** render in tiles into a target that fits the device. If the asked size is impossible, say so and offer the next one; never shrink silently.
12. **Code splitting**: `/` loads the studio only. Wardrobe, shop, AI, poster, social and photoshoot load on use or when idle.

## Proof
- A production build on a quiet machine is the reference; development numbers only find problems.
- `/device-check`: a page anyone can open on their own phone. It runs the measurable tests of section 21 on that device (turning 60 s, garment switches, drawers, body changes, 100 items, export, context loss), shows the numbers and lets the person save them as a file. Nothing is sent anywhere. This is our way to real iPhones and Androids.
- Emulation, throttling and real devices are kept in separate tables. No device is named unless it was used. Percentiles from the field (LCP, INP, CLS at p75) need real visitors, so lab values are called lab values.

## Who, in order
| Agent | Part |
|---|---|
| 9 performance (lead of this plan) | baseline in a production build, governor, resource manager, `/device-check`, stress tests, report; reviews every other part by measurement |
| 4 3D | uses the governor in film, stage, rail; context loss; warming up materials before a garment is shown; body change under 6 ms |
| 5, 5b garments | second detail level and size budgets at export |
| 4b interior | drawer moves as one group, contents instanced and frozen when still |
| 6 AI | worker queue, working copies, HEIC, cancel and job ids |
| 3 frontend | selective store reads, no React state per frame, lazy routes, long lists, safe areas and `svh`/`dvh`, settings page |
| 8 motion (wave 2) | touch: one gesture owner at a time, cancel, interrupt |
| 7 backend (wave 2) | uploads that resume, caching without private pictures |
| 10 QA (wave 2) | the 15 tests, desktop, emulated phones, real phones |
