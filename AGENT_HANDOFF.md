# Agent handoff
Current orders, 26 Dec 2026. Newer than docs/HANDOFF.md and the restart notes in docs/TEAM.md, whose agent ids are dead. Ownership table, machine rules and quality rules in docs/TEAM.md still hold. Lead: `main`.

## The product rule
UPLOAD = ADD TO MY RACK (the outfit does not change). SELECT ON THE RACK = WEAR ON THE MANNEQUIN, at once, one undo step, kept after a refresh. No Wear button, no dialogs, no drawers.
In code: `useRackStore.getState().select(closetItemId)` wears. `takeOff(id)` takes off. `undo()` goes back. There is no preview state any more.

## Five pages
| Address | Page | What it is |
|---|---|---|
| `/` | Home | greeting, today's outfit on the mannequin, quick actions, recently added, saved looks, weather |
| `/wardrobe` | Wardrobe | the chrome rack beside the mannequin, category, add, search, favorites. This is today's `src/components/rack/Rack.tsx` |
| `/studio` | Studio | large mannequin, On Me or Mannequin, body, turn, compare, undo and redo, Style Me, Fit Check, Save Look |
| `/discover` | Discover | inspiration and imports |
| `/profile` | Profile | measurements, lookbook, wishlist, calendar, settings |
One stage (`StageHost`) serves Home, Wardrobe and Studio. Bottom navigation on phones has these five.

## Rack categories shown
Shirts, Pants, Hoodies, Jackets, Shorts, Shoes, Accessories, Favorites.

## Who holds what now
- `main`: src/state/rack.ts, src/components/rack, src/three/wardrobe, tests/e2e/rack*.
- frontend: src/app pages, src/components/{shell,home,studio,ui,closet,profile,lookbook}. Architect: src/state otherwise, src/lib, src/data.
- garments: pipeline garments, src/three/garments, public/assets/garments. AI: src/ai, src/three/photo, public/assets/bases, pipeline/bases.
- Git: the project has version history now. Only `main` commits and pushes. Never delete or reset another agent's work.
- Private: docs/reference is never copied into public/, tests or any request.
- Memory is short (about 3 GB free): one browser or Blender job per agent at a time, always through scripts/heavy.mjs, under two minutes.

## Notes between agents
