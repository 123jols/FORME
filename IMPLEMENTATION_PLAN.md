# FORME implementation plan
Order of authority: `docs/SPEC_MASTER.md` (newest, wins on conflict), `docs/SPEC_WARDROBE.md`, `docs/SPEC.md`. Wardrobe design: `docs/WARDROBE_PLAN.md`. Nothing from the older briefs is dropped.

## What the master spec changes
1. **White cyclorama is the default studio.** Seamless curved backdrop, no horizon line, #FFFFFF at the top to about #D8D8D8 on the floor, #C5C5C5 in shadow. Real geometry and light: overhead softbox, gentle key, fill, edge light, contact shadow and ambient occlusion. Studios: White Cyclorama, Graphite, Carbon, Warm Architectural Gallery, Concrete, Golden Hour, Minimal Japanese Interior, Fashion Runway. `porcelain`, `carbon` and `gallery` stay as ids; `porcelain` becomes the white cyclorama. Palette in section 06.
2. **Studio composition.** Mannequin 75 to 82% of the canvas height. Look identifier top left. Outfit information on the right behind one thin vertical divider. Camera, rotation, pose and body controls at the bottom. Navigation: Studio, Wardrobe, Discover, Lookbook, Profile (Closet lives inside Wardrobe).
3. **Look Rotation** (section 15). A shallow curved line-up of whole dressed mannequins in the white studio: chosen look in front and sharp, neighbours smaller, softer and fading into the white. Drag or swipe, camera eases, information follows, thin progress line with look numbers, edit any look at once. See `docs/reference/p1-look-rotation.png` (composition only; no brand, text or people copied). All figures share one body; neighbours use cached lower detail.
4. **The Wardrobe, Drag to Wear, shoes, accessories**: as in the wardrobe plan. References 5, 6, 7 and `p2-streetwear.png` (back three-quarter view, boxy hoodie over stacked wide trousers, light grey studio).
   - 5, rail: one thin polished tube edge to edge at a third of the height, black hangers with wire hooks, trousers on a clip hanger, each piece turned a different amount, hems at different heights, cool grey backdrop, pale floor, one long soft detached shadow.
   - 6, trousers: very wide, heavy folds, gathered elastic waistband with its inside visible, drawcords with metal tips, stacking over plain white sneakers, one foot forward, big centre pair with two turned pairs behind, low camera.
   - 7, hoodies: black, no floor, boxy and cropped, full sleeves gathered at the cuff, upright hollow hood, soft rim light, matte cloth.
   - Never copy logos, graphics, slogans or names from any reference.
5. **Original features** (section 21): Fit Mirror, One Piece Five Looks, Silhouette Studio, Time of Day, Walk Test, Fit Reveal, Wardrobe Intelligence, Favorite Rack, Reverse Styling, Style Evolution. After the core works, in that order of value: Silhouette Studio, Time of Day, One Piece Five Looks, Favorite Rack, Reverse Styling, Wardrobe Intelligence, Fit Mirror, Fit Reveal, Walk Test, Style Evolution.

## Stages
- **A** dressed mannequin in the white studio at `/`
- **B** wardrobe rail slice: browse, focus, preview, Wear, drag to wear
- **C** Look Rotation, float, trousers, shoes, accessories, Outfit Breakdown and export
- **D** closet, import, stylist, accounts, sync, social, planning, photoshoot
- **D2** My Wardrobe: the user's real closet as furniture (`docs/MY_WARDROBE_PLAN.md`)
- **E** original features
- **F** three refinement passes (creative direction, physical realism, interaction), security, performance, full test run, production build, final report

**One rack replaces the closet furniture** (user, 26 Dec, overrides D2 storage): `docs/SPEC_SIMPLE_WARDROBE.md`, plan in `docs/RACK_PLAN.md`.

**Mobile smoothness** (a rule for all stages): `docs/SPEC_PERFORMANCE.md`, plan in `docs/PERFORMANCE_PLAN.md`.

**Faithful clothes and Realistic Fit Check** (highest priority, beside the drawer path): `docs/SPEC_TRY_ON.md`, plan in `docs/TRY_ON_PLAN.md`.

**Fit Check and test closet** (user request, before D3): `docs/FIT_CHECK.md`.

**D3. Shop to Closet** (after the first D2 slice works): `docs/SPEC_SHOP_TO_CLOSET.md`, plan in `docs/SHOP_TO_CLOSET_PLAN.md`.

## Research notes (25 Dec 2026)
- Opus 5.6 (official model page): 1M context, 128K output, thinking always on, five effort levels with medium as default. Claude Code agent definitions live in `.claude/agents/` with `model`, `effort` and `memory` fields.
- Fabric: MeshPhysicalMaterial `sheen` with high roughness and a thread-scale normal map for cotton, fleece, wool and knit. It costs GPU time, so only for cloth that is large on screen.
- Both Pinterest videos play logged out but a login box covers the right part; only the visible left part was studied.

## Document map
The spec's file names and where the content lives: ARCHITECTURE.md is `docs/ARCHITECTURE.md`; DESIGN_SYSTEM.md is `docs/DESIGN.md`; AGENT_HANDOFF.md is `docs/HANDOFF.md`; TEST_REPORT.md is `docs/QA.md`. The lead moves them to the root in stage F, once nobody is writing to them.
