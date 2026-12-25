# Tasks

Every section of `docs/SPEC_MASTER.md` (M), `docs/SPEC_WARDROBE.md` (W) and `docs/SPEC.md` (S). Owners are agent numbers in `docs/TEAM.md`.

Reviewed 25 Dec 2026, about 15:45, by listing files on disk, not by using the app. Update your own rows when a state changes.

- **done**: built and tested by its owner
- **rules**: state and logic exist with unit tests, no confirmed screen
- **code**: code is on disk, not confirmed in a browser by this review
- **part**: some of it exists, the note says what is missing
- **todo**: nothing usable yet

No row counts as verified for release until agent 10 has run it in a browser.

## Master spec
| Section | Requirement | Owner | State | Note |
|---|---|---|---|---|
| M00, M01, M02 | Research, autonomy, ten agents | lead | part | plan and ownership written, all agents active |
| M03, M04 | Design research, seven references | 2 | part | videos only partly visible, see IMPLEMENTATION_PLAN.md |
| M05 | Identity, wordmark, icons | 2 | code | |
| M06 | Palette, typography, tokens | 2 | part | master palette replaces the first one |
| M07 | Anti-AI rules | 2, 10 | todo | judged in the refinement passes |
| M08 | Architecture and stack | 1 | done | docs/ARCHITECTURE.md |
| M09 | White cyclorama | 4 | part | seamless floor on disk, master look not confirmed |
| M09 | Eight studios | 1, 4 | part | ids, labels and state done; graphite, concrete, golden, interior and runway sets missing |
| M10 | Application shell and navigation | 3 | part | navigation still says Closet; discover, lookbook, profile pages missing |
| M11 | Mannequin mesh, solver, finishes, poses | 4 | code | |
| M11 | Measurements, estimates, body profiles | 1 | done | |
| M11 | Body Studio with wheels and ruler | 3, 8 | code | |
| M12 | Garments, fabrics, controls, clipping | 5 | part | 2 garments in the manifest: tee-heavyweight, retro-sneakers |
| M12 | Layer order set by the user | 1, 5, 3 | rules | renderer reads it; on-screen control missing, layered pair not seen yet |
| M13 | The Wardrobe | 3, 4, 5, 8 | part | see W rows |
| M14 | Drag to Wear, preview, compare | 1, 3, 4, 8 | part | store done, interface code on disk, 3D scene missing |
| M15 | Look Rotation | 1, 3, 4, 8 | rules | screen and figures missing |
| M16 | Steal the Fit | 6 | part | colour and vocabulary helpers only |
| M17 | AI stylist, three variations, locks | 6 | part | rule-based variations and locks done, no language input |
| M18 | Digital closet | 3, 6 | code | background removal and recognition missing |
| M18 | Cost per wear, laundry, wear history, Wear Again | 1 | done | |
| M19 | Outfit Breakdown, eight templates, exports | 2, 8, 3 | code | no route on disk yet |
| M20 | Compare up to three, slider | 3, 4 | todo | stage options for several figures exist |
| M20 | Style DNA, calendar, budget, weather, Pack My Bag, Find Similar | 1, 3 | rules | search links only, no live listings |
| M20 | Lookbook, collections, covers, reordering | 1, 3 | rules | |
| M20 | Social Fit Check | 7, 3 | todo | |
| M20 | Virtual Photoshoot, turntable | 4, 3 | part | recorder code on disk, no page |
| M21.01 | Fit Mirror | 6, 3 | todo | |
| M21.02, .09 | One Piece Five Looks, Reverse Styling | 1, 3 | rules | |
| M21.03, .04 | Silhouette Studio, Time of Day | 1, 4, 3 | rules | stage support missing |
| M21.05 | Walk Test | 8, 4 | part | motion code on disk |
| M21.06 | Fit Reveal | 8, 4 | part | motion code on disk |
| M21.07 | Wardrobe Intelligence | 1, 3 | rules | |
| M21.08 | Favorite Rack | 1, 3, 4 | rules | |
| M21.10 | Style Evolution | 1, 3 | rules | |
| M22 | Motion system | 8 | code | |
| M23 | Mobile: Browse, Fit, Inspect, gestures, sheets | 3, 8 | part | |
| M24 | Database, accounts, private storage, jobs | 7 | todo | local library, merge and validation ready |
| M24 | Guest persistence and undo | 1 | done | |
| M25 | Free-first providers, no key needed | 6 | todo | core state works offline and without keys |
| M26 | Security and privacy | 9, 7 | part | request guards on disk; accounts, deletion and export missing |
| M27 | Performance and fallback | 9, 4 | part | fallback view on disk, nothing measured |
| M28 | Eight starter outfits | 1, 5 | part | data done; no look is complete until its garments land |
| M28 | Asset licence manifest | 5, 4 | todo | public/assets/LICENSES.json is required |
| M29 | Roadmap stages A to F | lead | part | stage A |
| M30 | Screenshots at seven sizes, three passes | 10, 2 | todo | |
| M31 | Thirty acceptance workflows | 10 | todo | e2e drafts for five journeys |
| M32 | Setup, deployment, .env.example, final report | 1, 7, 9 | todo | |
| M33 | Creative challenge | all | todo | judged at the end |

## Wardrobe spec
| Section | Requirement | Owner | State | Note |
|---|---|---|---|---|
| W01, W02 | Integration, tap the shirt to enter | 1, 3, 4 | part | overlay code on disk, 3D scene missing |
| W03 | Chrome rack, hangers, sway | 4, 5, 8 | part | motion only; `hang` morphs missing |
| W04 | Floating hoodies | 4, 5 | todo | no hoodie mesh |
| W05 | Invisible mannequin, trouser controls | 4, 5 | todo | no trousers mesh; control names agreed |
| W06 | Shoe studio | 4, 3 | todo | |
| W07 | Accessory displays | 4, 5 | todo | no accessory mesh |
| W08 | Drag to Wear | 1, 3, 4, 8 | part | store done, pointer code on disk |
| W09 | Preview, apply, compare-hold, peek | 1, 3 | part | store done, buttons on disk |
| W10, W11 | Desktop and phone layouts | 3 | code | |
| W12 | Four display modes, remembered per category | 1, 3, 4 | part | memory done, 3D displays missing |
| W13 | Motion | 8 | code | |
| W14 | Materials, three lights | 5, 4 | part | light choice stored |
| W15 | Smart match, complete the look, colour harmony, fit memory, recently worn, closet only, quick swap | 1, 3 | rules | |
| W15 | Fit transition recording | 4, 8 | todo | |
| W16 | Performance techniques | 4, 9 | part | |
| W17 | Quality bar | 2, 10 | todo | |
| W18 | Twenty-step workflow | 10 | todo | |

## My Wardrobe, Fit Check, Try-on, Shop (newest first)
| Part | Requirement | Owner | State | Note |
|---|---|---|---|---|
| T1 | Types for photo on garment, measures, finished pictures | 1 | done | photoCloth, measures, FitPicture; unit tests |
| T2 | Measures to garment controls, no uniform scaling | 1, 5 | part | rules tested; the manifest has no `measured` yet |
| T3 | Photo warp, cloth fill, print layer | 6, 5, 4 | todo | |
| T4 | Realistic Fit Check: Studio render, AI picture | 4, 6, 3 | todo | store ready |
| F1 | Test closet: add, remove, one undo each | 1, 3 | part | store tested; 13 of 25 pieces have a mesh |
| F2 | Fit Check summary | 1, 3, 8 | part | function tested, screen on disk, not checked by QA |
| F3 | green-33 in the drawer | 1, 3, 5 | part | saveFit tested; jersey and charcoal denim missing |
| C1 | My Wardrobe: storage, moves, laundry, search, statistics, today | 1 | done | unit tests |
| C2 | My Wardrobe: furniture, screens, scanner | 3, 4, 6 | part | needs a run of the 22-step journey |
| B1 | Owned only where status says owned | 1 | done | wired in all owned-only rules |
| B2 | Shop store, draft, bag, compatibility | 1 | code | on disk, no tests yet (wave 2) |
| B3 | Wishes become items with one id | 1, 6 | code | switched off until the stylist reads useWishlist |

## First spec, where it asks for more than the newer ones
| Section | Requirement | Owner | State | Note |
|---|---|---|---|---|
| S06 | Settings, wishlist and calendar pages | 3 | rules | |
| S09 | Dresses, skirts, coats, bags, hats, sandals, tank tops, jewelry | 5 | todo | after the first 22 garments |
| S14 | Compare modes: day and night, budget and premium, bought and owned | 3 | todo | |
| S14 | Fit Remix, versions | 1, 6 | rules | |
| S16 | Discover, private links, polls, reports, blocking | 7, 3 | todo | starter collections exist |
| S18 | Walking distance, air conditioning, occasion | 1 | rules | |
| S19 | Ten photoshoot scenes, nine poses | 4 | part | 2 scene sets on disk |
| S24 | PWA, offline page, reduced motion, keyboard | 3, 9 | code | |
| S27, S28 | Visual QA, ten journeys | 10 | todo | |

The remaining sections of the first spec are covered above: S07 by M10, S08 by M11, S10 by M16, S11 by M17, S12 by M18, S13 by M19, S15 and S17 by M20, S20 by M22, S21 by M24, S22 by M25, S23 by M26, S25 by M28, S26 and S29 by M29 and M32.

## Not verified
- Uniqlo, H&M and Carousell refuse scripted requests (403), so their search links were not opened. Shopee, Lazada, Zalora and Zara answered 200. Check all by hand.
