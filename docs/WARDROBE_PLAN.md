# THE WARDROBE: build plan
Brief: `docs/SPEC_WARDROBE.md` (read your sections). It adds to `docs/SPEC.md` and replaces only the garment picking part of the studio. References: the Pinterest pin could not be read and the three new images did not arrive, so work from the written descriptions plus `docs/reference/1..4.png`.

## Order
1. Milestone unchanged: `/` shows the mannequin in look 001.
2. Vertical slice: tap the shirt, rack with 4 or more real garments, drag, focus, preview, Wear, close. Desktop, then phone.
3. Float (hoodies), invisible mannequin (trousers), shoes and accessories, drag to wear, inspect.
4. Smart features (section 15).

## Decisions
- **One canvas, one scene.** The wardrobe is a mode of the existing stage, not a second WebGL context or route. The mannequin slides right, the rail enters from the left, same floor and light. URL: `/?wardrobe=top` (slot or `hoodie`), so back and refresh work.
- **One mesh per garment.** Rack, float, inspect and worn all use `<id>.glb`:
  - *worn*: as now.
  - *float / invisible mannequin*: the worn shape on the current body, body not drawn. So collar, cuffs, hem and waistband need real thickness and an inside surface; no holes, no paper-thin edges.
  - *rack*: morph target `hang`, simulated on a hanger collider from the same topology (sleeves fall, shoulders carry the weight). `hang` = 0 to 1 gives a continuous path from hanger to body, which is the drag-to-wear transition.
- **Sway** is a spring per hanger (angle, twist) plus a vertex-shader lag growing with distance below the shoulder line. Stiffness, damping and lag come from a table per fabric. No cloth solver at runtime. When still, zero frames are drawn.
- **Preview never writes to the outfit.** Store holds `preview` separately; the stage renders `outfit + preview`. Wear commits one undo step. Compare-hold drops the preview while held. `peek` opens or hides the outer layer for inspection only and is always restored.
- Only garments with a real mesh appear on the rail. Fabric weight (GSM) shows only if the garment data has it. No invented counts or names.

## Contracts (architect adds these to `src/contracts` and `src/state/wardrobe.ts` first)
`WardrobeCategory` = top | outerwear | hoodie | bottom | shoes | accessory; `WardrobeDisplay` = rack | float | gallery | compact, remembered per category; `WardrobeLight` = porcelain | graphite | carbon.
Store: open, category, index (float, follows the drag), focusId, display, light, split (0.35..0.75, default 0.58), preview: OutfitItem | null, comparing, peek, inspecting, drag: {garmentId, x, y, over: Slot | null} | null, favorites, recent; actions openAt, close, focus, setPreview, wear, keepOriginal, setCompare, setPeek, startDrag, moveDrag, drop.
`GarmentDef` gains optional `gsm`, `sway` override, `hoodie` tag; new controls `hang`, `waistSize`, `inseam`, `legWidth`, `cuff`.

## Ownership
| Agent | Part |
|---|---|
| 1 architect | contracts, store, tests for preview, compare, undo; smart match, complete the look, colour harmony, fit memory (pure logic in `src/lib`) |
| 2 creative | light and type direction for the three environments, hanger and rail look, caption layout, visual review |
| 3 frontend | `src/components/wardrobe/` (DOM overlay): categories, caption, swatches, fit, actions, phone modes browse, fit and inspect, compact grid, keyboard and screen reader path, no-WebGL fallback |
| 4 3D | `src/three/wardrobe/` scene, rail, hangers, floating and invisible-mannequin layouts, shoe and accessory staging, camera, lights, picking, level of detail |
| 5 garments | `hang` morphs, inside surfaces, trouser controls, new pieces below |
| 8 motion | `src/motion/wardrobe/`: springs, rail momentum and snapping, focus spread, drag to wear, wear and return choreography, reduced motion. Pure and tested; 3D calls them per frame |
| 6, 7, 9, 10 | join after the milestone: closet and import into the rail, persistence, performance, the 20-step test in section 18 |

New pieces after the first 001 set, by value: hoodie-zip-charcoal, puffer-olive, denim-jacket, oxford-navy, baggy-denim, sweatpants, parachute-pants, tote-bag, cap, chain. Colour variants (washed black tee, black sweatshirt) reuse meshes. Quality before count.
