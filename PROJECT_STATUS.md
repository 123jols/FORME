# Project status

Updated 25 Dec 2026, 23:50. Read this first when picking the project up again.

1. Rules, ownership and waves: `docs/TEAM.md`. Briefs: `docs/briefs/`. Plan: `IMPLEMENTATION_PLAN.md`. Requirement list: `TASKS.md`. Requests between agents: `docs/HANDOFF.md`.
2. Structure and data rules: `docs/ARCHITECTURE.md`. Types: `src/contracts/index.ts`.
3. Run with `npm run dev`, then open http://localhost:3000. No keys are needed for the studio.

## Order of work
1. **Wave 1, the drawer path:** My Wardrobe (`docs/MY_WARDROBE_PLAN.md`), test closet and Fit Check (`docs/FIT_CHECK.md`), the green-33 fit.
2. **Faithful clothes and Realistic Fit Check** (`docs/TRY_ON_PLAN.md`): the photo itself on the 3D garment.
3. **Wave 2:** Shop to Closet (`docs/SHOP_TO_CLOSET_PLAN.md`), account sync of the new fields, full QA.

## Now
- Types, stores and rules on disk with unit tests: My Wardrobe, test closet, saving a whole fit, Fit Check summary, garment measures to fit and lengths, keys and storage for finished pictures.
- On disk without tests: `src/state/shop.ts` and `src/lib/shop/*` (draft, bag, compatibility, wishes). The shop store is loaded with the app; `WISHES_ARE_ITEMS` in it is off, so old wishes stay where they are.
- 13 of the 25 test pieces have a 3D shape; the others appear in the test closet by themselves when their id is in the garment manifest.

## Known gaps
- green-33 is saved as a look but not in the collections: `football-jersey` and the wide-denim colour `washed-charcoal` are missing. Then add it to `src/data/collections.ts`.
- `GarmentDef.measured` is empty in the manifest, so real measures change the fit but no lengths yet.
- Accounts do not sync status, product, bag, test mark, photo on the garment, measures, look view and remembered storage yet (backend, wave 2).
- `src/ai/stylist` screens still read the old wishlist. Switch the wish migration on after that.
