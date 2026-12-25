# data-testid values used by the e2e suite

Everything not listed is found by role and accessible name.

| id | element |
|---|---|
| `stage` | wrapper of the 3D canvas; `data-ready="true"` after the first dressed frame, `data-yaw` in radians |
| `look-title`, `look-count` | look identifier |
| `slot-<WardrobeCategory>` | clothing category control |
| `garment-<garmentId>` | wearable thumbnail; `aria-pressed` when worn |
| `edit-panel` | caption of the piece in focus; `aria-label` is the garment name |
| `color-<colorId>`, `fit-<FitId>` | swatch and fit controls |
| `piece-<garmentId>` | worn piece in the outfit column; opens `edit-panel`, changes are direct |
| `wardrobe-wear`, `wardrobe-close` | wear the piece in focus, close the wardrobe |
| `piece-ideas` | outfits around the open piece (One Piece Five Looks) |
| `measure-<MeasurementKey>` | role `slider`, `aria-valuenow` in cm or kg |
| `view-front`, `view-side`, `view-back` | view controls |
| `open-body`, `open-import`, `open-compare`, `open-breakdown`, `open-looks`, `open-closet`, `open-discover`, `open-lookbook`, `open-profile` | entry points |
| `save-outfit`, `saved-outfit-<id>`, `undo`, `redo` | saving and history |
| `collection-new`, `collection-<id>` | lookbook collections |
| `closet-add`, `closet-file`, `closet-save`, `closet-item-<id>` | closet |
| `import-file`, `import-link`, `import-submit`, `import-confirm`, `import-apply` | Import Fit |
| `stylist-text`, `stylist-submit`, `stylist-look-<n>`, `account-submit` | stylist and account forms |
| `rotation-stage`, `rotation-look` (`data-look` = look number, text = name and pieces), `rotation-prev`, `rotation-next`, `rotation-edit` | Look Rotation |
| `compare-a`, `compare-b`, `compare-keep-a`, `compare-keep-b` | Compare |
| `breakdown-stage`, `breakdown-item-<garmentId>`, `export-poster` | Breakdown |
| **My Wardrobe** | |
| `open-my-wardrobe`, `wardrobe-leave`, `wardrobe-overview`, `wardrobe-search` | enter from the studio, back to the studio, close what is open, search field. The region is named "My Wardrobe" |
| `unit-<unitId>` with `data-kind`, `aria-expanded` | a piece of furniture; its text holds the name |
| `unit-add`, `unit-kind-<StorageKind>`, `unit-name`, `unit-save` | new furniture |
| `wardrobe-add`, `add-photo`, `add-gallery`, `add-scan`, `add-product`, `add-paste`, `add-manual`, `add-inspiration`, `add-outfit` | + Add to Wardrobe and its eight ways |
| `scan-file` (file input, present once the eight ways show), `scan-cutout` (img) | scanner |
| `item-name`, `item-category` (free text), `item-garment` (select, value = garment id of the similar shape or empty), `item-confirm` | details, for a scan and by hand |
| `store-<unitId>` with `data-kind` | where to put it |
| `owned-<itemId>` with `data-laundry` | one owned thing in the open unit or the search result |
| `item-sheet`, `item-photo` (img), `view-flat`, `view-hanging`, `view-ghost`, `view-mannequin` (`aria-pressed`) | the lifted piece |
| `item-wear`, `item-laundry`, `item-clean`, `item-return` | its actions |
| `open-today`, `today-look-<n>` with `data-items` = item ids by comma, `today-apply-<n>`, `today-close` | What should I wear today? n starts at 1 |
| `piece-<garmentId>` with `data-owned` = item id | worn piece that the user owns |
| `toast` | role `status`, results and errors |

Errors that belong to a form use role `alert`.

Development only: `window.__forme = { stage: StageControls, measure() }`.
`measure().garments` comes from the deformed vertices, never from the slider values.
`stage.railBounds()` returns the CSS px box of each piece on the 3D rail, keyed by garment id, so that a real pointer can pick it up.
In My Wardrobe the same call returns unit ids and, for what is open, item ids.
