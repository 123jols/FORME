# FORME test report

Owner: QA (agent 10). Real output only. A row says PASS only when the named test ran green on the date given.

## How to run
- Everything goes through the locks: `node scripts/heavy.mjs gpu -- npx playwright test [file]`, `node scripts/heavy.mjs cpu -- npx vitest run`.
- Run e2e test by test with `-g`. heavy.mjs stops a browser job after five minutes (exit 124): that is a limit, not a test result.
- Screens at seven sizes: `node scripts/heavy.mjs gpu -- node tests/visual/capture.mjs [--screens a,b] [--sizes 390x844] [--resume]`. Pictures and `report.json` go to `screens/`.
- Enlarged details: `node scripts/heavy.mjs gpu -- node tests/visual/closeups.mjs out.png "wear=all&pose=relaxed" [head neck shoes ...]`.
- Tests use real clicks, keys and touch. They read the mesh and screen boxes through `window.__forme`, which exists in development only. Nothing under test is mocked. AC19 calls the real TikTok endpoint.

## Acceptance workflows (master spec 31)
| # | Workflow | Test | Status |
|---|---|---|---|
| 1 | Open without registration | ac-01-05 AC1 | PASS 25 Dec 16:19. Failed at 16:10 on three acetate texture 404s; garments fixed them |
| 2 | Professionally dressed mannequin | AC2 | FAIL 25 Dec 16:10: only the leather jacket is missing, not built yet. The canvas share is not reached by the test until then |
| 3 | Rotate 360 degrees | AC3 | PASS 25 Dec 16:11 |
| 4, 5 | Height and weight, believable proportions | AC4 and AC5 | PASS 25 Dec 16:11 |
| 6 | Open the rack | ac-06-14 AC6 | Not proven: the test itself was wrong and is corrected, to be run again |
| 7 | Browse hanging garments | AC7 | FAIL: 1 of at least 4 tops, no 3D rail |
| 8 | Inspect from several angles | AC8 | Not proven, as 6 |
| 9 | Material and fit | AC9 | FAIL: too few garments |
| 10 | Drag onto the mannequin | AC10 | FAIL: too few garments |
| 11, 12, 13 | Trousers, footwear, accessory | AC11 to AC13 | FAIL: too few garments |
| 14 | Compare with the previous outfit | AC14 | FAIL: too few garments |
| 15, 16 | Save, refresh, reopen | ac-15-24 AC15 | FAIL: no lookbook page |
| 17, 18 | Upload a reference, recreate | ac-17-27 AC17 | FAIL: no import page |
| 19 | TikTok link and fallback | AC19 (2 tests) | FAIL: no import page |
| 20 | Editorial poster | ac-20-21 AC20 | FAIL: "The pieces could not be photographed" |
| 21 | Exported resolution | AC21 | FAIL, as 20 |
| 22 | Personal wardrobe collection | AC22 (2 tests) | FAIL: no lookbook page; the closet dialog did not open |
| 23 | Outfit variations | AC23 | FAIL: not built |
| 24 | Look Rotation | AC24 | FAIL: works by drag, buttons not yet proven; only one figure on stage |
| 25 | Mobile gestures | ac-25-mobile (3 tests) | Not run |
| 26 | Missing credentials | AC26 | FAIL: no import or stylist page |
| 27 | Invalid files | AC27 (2 tests) | Closet PASS; import FAIL, no page |
| 28 | Data isolation | ac-28 (server and app) | Not run |
| 29 | Accessibility | ac-29 (axe on 12 pages, keyboard, reduced motion) | Not run |
| 30 | Build and automated tests | lint, typecheck, vitest, build | 25 Dec 16:15: unit 549 PASS, 1 skipped, 1 FAIL (src/motion/breakdown.test.ts, sent to motion). Types PASS 16:12. Lint FAIL: 4 unused variables in closet-space.ts (sent to architect). Build not run |

The 20 wardrobe steps (SPEC_WARDROBE 18) are one test: `wardrobe-20.spec.ts`. Two outfits side by side (SPEC 28, test 6): `journey-6-compare.spec.ts`.

## Refinement passes
Not started. They begin when jacket, denim, tee, sneakers and watch render together. Early findings already sent to owners:

| Finding | Owner | State |
|---|---|---|
| Denim reads as sweatpants: no fly, pockets, side seams or fading visible (`screens/qa/r2/studio-zoom.png`) | garments | accepted, after the jacket |
| Regular dot grid on tee and denim at normal distance | garments | accepted, cause not established |
| Tee: ridge across the lower back, bump above the hem on the hanger. Trousers keep the ankle stack on the hanger (`screens/3d/rr.png`, 15:56) | garments | accepted |
| Floor shadow is two wings beside the figure, weak under the soles, hard-edged while moving | 3D | sent 16:14 |
| Tee hangs like a stiff bell, hem arches up, ripples on heavy bodies, collar stands off the neck, too long | garments | open |
| Sneaker outsole reads as a platform, lace loops stick out | garments | open |
| Head outline polygonal, sharp chin | 3D | improved 15:33, to be checked close up |

## My Wardrobe (SPEC_MY_WARDROBE 17)
One journey with all 22 steps, `tests/e2e/my-wardrobe.ts`, run by `my-wardrobe-22.spec.ts` (mouse) and `my-wardrobe-22-mobile.spec.ts` (touch, 390 x 844). Not run: `/` has no My Wardrobe yet, and neither the furniture nor `src/components/my-wardrobe` exists.
- The shirt is a stand-in made at run time: the photographed tee in reference 2, dyed green, with an orange block print. It is not a photo of a real person's closet.
- The colour and the print are looked for in the cutout, in the drawer, on the mannequin and on the poster, so a generic grey stand-in cannot pass.
- Step 21 puts the only other top in the wash. The returned shirt must then be suggested, which proves that it is available again.

## Shop to Closet (SPEC_SHOP_TO_CLOSET 18)
| # | Test | Must also hold | Status |
|---|---|---|---|
| 1 | Shopping link | a shop that is not connected leads to "Add a screenshot" with the link kept | not run |
| 2 | Screenshot import | no price or detail without a source | not run |
| 3 | Digital drawer | survives a refresh | not run |
| 4 | Clothing rack | | not run |
| 5 | Mixed outfit | remaining cost counts owned pieces as 0, unknown shipping stays unknown | not run |
| 6 | Ownership | an unpurchased item is in no owned-only result: stylist, today, smart match, statistics, unlocks, budget | not run |
| 7 | Size chart | cm and inch, flat and around; says when information is missing | not run |
| 8 | Mobile | | not run |
| 9 | Error recovery | every failure offers a way on | not run |

These tests are not written yet; they follow the My Wardrobe journey, once the screens exist.
