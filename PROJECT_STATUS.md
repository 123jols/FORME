# Project status
Updated 26 Dec 2026. Read this first, then `AGENT_HANDOFF.md` (who does what now) and `TASKS.md` (what is left).

- Run: `npm run dev`, then http://localhost:3000. No keys are needed.
- Structure and data rules: `docs/ARCHITECTURE.md`. Types: `src/contracts/index.ts`. 3D files: `docs/ASSET_CONTRACT.md`. Look: `docs/DESIGN.md`.
- Code: https://github.com/123jols/FORME (`main`). Live static copy: https://123jols.github.io/FORME/ (`gh-pages`, built with `npm run build:pages`). The live copy has no accounts and no server.

## The product rule
Upload adds to the rack and changes nothing else. A press on the rack wears the piece at once, keeps everything else, is one Undo step and survives a refresh. No Wear button, no dialogs, no drawers.

## What is replaced
Drawers, shelves, cabinets and the preview-then-confirm step are gone. `docs/MY_WARDROBE_PLAN.md`, the storage parts of `docs/SHOP_TO_CLOSET_PLAN.md` and the "tap = preview" line in `docs/RACK_PLAN.md` no longer apply.
