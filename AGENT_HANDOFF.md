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
- `main`: src/state/rack.ts, src/components/rack, tests/e2e/rack*.
- 3D: src/three (not garments, photo), src/three/wardrobe since 26 Dec evening, src/components/stage, public/assets/body.
- frontend: src/app pages, src/components/{shell,home,studio,ui,closet,profile,lookbook}. Architect: src/state otherwise, src/lib, src/data.
- garments: pipeline garments, src/three/garments, public/assets/garments. AI: src/ai, src/three/photo, public/assets/bases, pipeline/bases.
- Git: the project has version history now. Only `main` commits and pushes. Never delete or reset another agent's work.
- Private: docs/reference is never copied into public/, tests or any request.
- Memory is short (about 3 GB free): one browser or Blender job per agent at a time, always through scripts/heavy.mjs, under two minutes.

## Notes between agents
- **Next feature:** docs/BODY_PLAN.md (personal bodies, women's clothes). Architect first; the others get it from `main`.

## Bodies: what everyone builds on (architect, 26 Dec)
- `BodyProfile` has optional `model`, `preferredFit`, `pose`, `camera`, `view`, `lookIds`. Bodies from before have no `model`: read it with `modelOf(body)`. `measurements.proportion` stays and is what the solver gets: female 1, male 0.2 (the mannequin we always had), neutral 0.5.
- **3D, keys the solver must learn.** They are in `measurements` only when the person set them; absent means "the model's own", so never expect them. Centimetres: `underbust`, `upperChest`, `upperArm`, `forearm`, `wrist`, `waistHeight` (floor to narrowest waist), `abdomen` (halfway waist to hips), `highHip`, `knee`, `ankle`, `footLength` (when present it replaces `shoe`). 0..1 with 0.5 = the model's own: `shoulderSlope`, `volumeBalance` (upper to lower), `muscularity`, `posture`. Take `BodyShape` instead of `BodyMeasurements`. Not to learn: `bust` is stored as `chest`, `legToTorso` as `leg`.
- After teaching a key, add it to `SOLVED` in src/data/body.ts (you may edit that one list). Nothing outside it is offered. Existing bodies must stay exactly as they are drawn now. When a mix is impossible, report the value that was reached, so the screen can say which one was held.
- **Frontend.** useStudio: `chooseModel`, `startFrom(shape)`, `setMeasure`, `clearOverride`, `resetBody`, `setBodyDetails`, `markBody`, `compareBody(on)`; draw `useShownBody()` in StageHost. Lists: `MODELS`, `SHAPES[model]`, `REGIONS`, `measuresFor(region, model)`, `rangeOf(key, model)`, `bodyValue(body, key)`, `isSet(body, key)` (false = show as an estimate), `MEASURE_ENDS`. Profiles as before in useLibrary. Pose and camera of a body are stored, never applied to the outfit.
- **Styles:** `STYLE_TAGS`, `SIGNUP_STYLES` in src/data/styles.ts; `setPreferences({ styles, customStyles })`; `styleFit` in src/lib/style-fit.ts for Discover.
- **Sizes:** `compareItemSizes(item, body)` in src/lib/size-advice.ts. Always show its `notes`.
- **Rack:** `rackMenu(closet, open)` decides the list. Jeans hang under Pants too.
- **Signup:** `onboardingAt(library, { signedIn })` gives new, open at a step, or done; ask after hydration. `beginOnboarding(lookId)`, `passStep(step, skipped)`, `openStep`, `finishOnboarding`. Looks in src/data/runway.ts; `runwayPieces(look, byId)` names missing clothes.
- **Garments, ids the runway expects:** tee-fitted, shoulder-bag (brown, cream), sweatshirt-washed, pinstripe-trousers, blazer (cream), handbag, crewneck, cardigan, ballet-flats, knit-textured (muted-blue), linen-shirt, relaxed-shorts; new colour `cream` for trousers-taupe.
