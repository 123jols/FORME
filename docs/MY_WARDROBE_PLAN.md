> **Replaced on 26 Dec 2026 by `docs/RACK_PLAN.md`.** Drawers, shelves and furniture are no longer wanted. Kept for reference.

# My Wardrobe: build plan
Brief: `docs/SPEC_MY_WARDROBE.md`. The user's real closet as furniture in the white studio, dressed onto their mannequin. It extends The Wardrobe (rail, preview, Wear, drag to wear); it does not replace it. Lives at `/wardrobe` with the stage visible; the closet lists become its compact, accessible view.

## Decisions
- **Same canvas.** The furniture is a third stage mode beside studio and rail. One modular unit, built in code from panels with small bevels: hanging bay with the existing chrome rail, six drawers, open shelves, shoe cabinet with doors, accessory tray, bag shelf, laundry basket, favourites. Finishes: matte white, natural oak, dark walnut, brushed aluminium, dark graphite. Warm light strips inside, soft shadow on the cyclorama. Wood textures CC0.
- **Only what is open is detailed.** Closed drawers draw nothing inside. An open drawer shows at most about 24 folded pieces.
- **One item, several shapes, one identity** (`ClosetItem.id`): cutout image; `folded` mesh (a small set of generic folded shapes per garment family: tee, shirt, knit or hoodie, trousers, shorts; coloured and printed per item); hanging and worn from the template garment GLB. Folded to unfolded is a directed crossfade with lift, not cloth physics.
- **Personalising the template**: base colour from the photo, plus a `print` layer: the extracted print as a texture projected on the front or back in garment space (position, size, rotation editable), or a repeating pattern. Always labelled "Shown on a similar 3D shape". No template match: show the cutout honestly and say it cannot be worn yet. Never swap in an unrelated garment silently.
- **Local first**: scanning runs in the browser with the existing vision code (cutout, category, colours). Neckline, sleeve, material and fit are suggestions only when really measured; otherwise the user picks. Try-on and reconstruction providers stay honest "not connected" adapters.
- **Laundry**: clean, worn, in laundry, washing, drying, ready to store. Changes only when the user confirms. Anything but clean is left out of suggestions. The home position is kept, so "return" works.
- **What should I wear today?**: three editable looks (Casual, Elevated, Experimental) by local rules over owned, clean, wearable items with real ids, weather if switched on. Says so when the closet is too small; never invents.

## Contracts (architect first, in `src/contracts` and `src/state/closet-space.ts`)
StorageUnit { id, kind: rail|drawer|shelf|cabinet|tray|bag|basket|favorites, name, order, capacity }, StoragePlace { unitId, index } on ClosetItem as `place` and `home`; laundry gains the six states with migration from the old three; `print` { image: BlobRef, side: front|back, x, y, scale, rotate, repeat }, `photos` by view, `category` free text; WardrobeLayout { finish, units }. Actions: add, rename, reorder and remove unit (items move, never deleted), place, move, toLaundry, setLaundry, returnHome, wear and undress an owned item. Selectors: itemsIn(unit), available(), search(query), duplicates(item), statistics(). All undoable where it changes the outfit, persisted for guests, synced for accounts.

## Who
| Agent | Part |
|---|---|
| 1 architect | contracts, store, migration of saved data, search, sorting, duplicates, statistics, "today" rules, tests |
| 4b interior | `src/three/closet/`: furniture, drawers, doors, trays, basket, folded stacks, camera stops, picking |
| 5 garments | folded meshes and the `print` layer in the garment material, more template garments |
| 5b goods | shoes and accessories as before; watch and jewellery rest shapes for the tray |
| 6 AI | scanner flow (photo to cutout to details to confirm), bulk scan, print extraction, duplicates by image |
| 7 backend | tables and policies from section 15, private photos, sync |
| 3 frontend | `src/components/my-wardrobe/`: overlay, Add to Wardrobe, item sheet, view modes (flat, hanging, ghost, mannequin), Get Dressed, laundry, compact view |
| 8 motion | drawer slide with soft stop, lift, unfold, place, camera stops; timings in section 16 |
| 10 QA | the 22-step journey in section 17, desktop and phone |

Order: Look 001 and the rail stay first. Then one slice: open a drawer, add a shirt from a photo, see it folded, wear it, reload. Then the rest.
