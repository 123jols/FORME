# FORME architecture

Next.js 16 App Router, one persistent WebGL canvas, guest-first data. The studio works without accounts, keys or a database.

## Layers (imports go downwards only)
| Layer | Folder | Notes |
|---|---|---|
| Pages | `src/app`, `src/components/*` | read stores, call actions, own no domain rules |
| 3D | `src/three`, `src/components/stage` | gets `StageOptions`, returns `StageControls` (`src/three/types.ts`) |
| State | `src/state` | Zustand stores and IndexedDB |
| Rules | `src/lib` | pure functions, tested in `tests/unit` |
| Content | `src/data` | starter looks, collections, body defaults, labels |
| Contracts | `src/contracts` | shared types; runtime validation in `src/state/schema.ts` |

Known exception: `lib/units.ts` takes conversion constants from the pure module `components/wheel/units.ts`, so there is one copy.

## State
`hydrateAll()` runs once in `components/shell/AppState.tsx`. Nothing that depends on saved data renders before `useHydrated()`.
- **studio**: the outfit on the mannequin, body, scene, lighting, camera, history and named versions. `StudioDoc` is what undo restores. `begin()` and `commit()` turn a drag into one step; without them, repeats of one control within 700 ms join. `dirty` compares a fingerprint with the last opened or saved look. The body is not part of a look.
- **library**: looks, collections, closet, wishlist, calendar, wears, profiles, preferences, likes and dismissals (`LibraryData`). This is what sync, export and guest migration carry. Every `remove*` returns an undo function. Deletions leave a tombstone in `deleted`.
- **prefs**: device settings, weather city, budget, photo consent. Not synced.
- **wardrobe**: THE WARDROBE (`state/wardrobe.ts`). `preview` is separate from the outfit; `useStageItems()` gives the stage outfit + preview, compare and peek. Only `wear`, `drop` and `rewear` change the outfit, one undo step each. Display modes, light, split, favourites, fit memory and recent combinations persist. Rules in `lib/wardrobe.ts`, suggestions in `lib/smart.ts`.
- **rotation**: Look Rotation. A list of look ids and a position. The look open in the studio appears with its unsaved changes. Only `edit()` touches the studio.
- **lens**: Silhouette Studio and Time of Day. A way of looking, so neither saved nor undoable.
- **layers**: one garment per slot, or two for tops and outerwear. `OutfitItem.layer` overrides the manifest; always read `layerOf`.
- **garments**: the manifest, validated entry by entry. An outfit that names an unsupported colour, fit or control falls back to the garment's default.

The studio holds the body on screen and the library holds saved profiles. `linkBody` in `state/index.ts` keeps them equal: the newer `updatedAt` wins, and a drag is written when it ends.

## Persistence (`state/persist.ts`)
IndexedDB database `forme` (JSON envelopes `{ v, savedAt, data }`) and `forme-blobs` (images).
- Nothing is written before the saved value was read, so defaults cannot overwrite data.
- Data from a newer app version is left untouched, and the session does not save.
- What is still unsaved when the page closes goes to localStorage (`forme:pending:<key>`) and is picked up on the next load.
- Tabs share the library, prefs and wardrobe through a BroadcastChannel. A library write that finds another tab's newer data merges with it inside the same transaction; the other stores keep the last write. A tab that meets data from a newer version stops saving.
- Records are validated one by one. Damaged ones are left out after the original is copied to `<key>:backup:<time>`.
- To change a shape: raise `version` and add `migrations[oldVersion]`.
- Unused images are deleted at startup once they are a day old, so Undo and unfinished imports keep working.

## Merging
`lib/merge.ts` combines two libraries: newest edit per record, tombstones win over older edits, the untouched default body never displaces a real one.

## Outside services
Open-Meteo is called from the browser with coordinates rounded to about 1 km, only after weather is turned on. CSP needs `connect-src https://api.open-meteo.com https://geocoding-api.open-meteo.com`. Shops are search links only.

## Checks
`npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`, `npm run build`. Use `scripts/heavy.mjs` when several people share the machine.
