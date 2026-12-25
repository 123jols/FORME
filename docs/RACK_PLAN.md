# One rack: the simplified wardrobe
Brief: `docs/SPEC_SIMPLE_WARDROBE.md` (26 Dec 2026). **It overrides** every earlier requirement about drawers, shelves, cabinets, trays, folded stacks, storage choice and closet furniture (`docs/MY_WARDROBE_PLAN.md`, storage parts of `docs/SHOP_TO_CLOSET_PLAN.md` and `docs/FIT_CHECK.md`). Everything else stays: wear what I add, shopping import, performance, Fit Check, looks, laundry data.

## The one screen
`/` is the studio and the wardrobe. Choose, browse, wear.
- **Desktop.** Left: small heading "What do you want to wear today?", category dropdown (Shirts by default, last choice remembered), the chrome rack, name of the selected piece, "+ Add Clothes". Right: large whole mannequin, "On Me | Mannequin", quiet turn and measurement controls. Bottom: Undo, Style Me, Save Look. No side panels, almost no dividers.
- **Phone.** Top: wordmark, On Me | Mannequin. Middle: the whole mannequin. Below: heading, dropdown, rack. Bottom: + Add Clothes, Style Me, Save Look. The rack grows for a closer look and folds away; the mannequin is reframed each time and never permanently covered.
- One 3D canvas, one scene: rack and mannequin stand in the same light on the same white floor.
- Fit Check, Export, Compare, Outfit Breakdown, pose, light and body stay reachable from one quiet "More" control. Fit Check also after Save Look.
- Navigation: Studio, Discover, Lookbook, Profile. `/wardrobe` and `/closet` lead to `/`; old links with `?test=1` or `?save=` open their sheet there.

## Categories
All Clothes, Shirts, Pants, Hoodies, Jackets, Shorts, Dresses, Shoes, Accessories, Full Outfits, Favorites. One pure function `categoryOf(item)`, used everywhere; the user's correction is kept on the item. Shirts means tees, polos, shirts, jerseys, knit tops. Changing category swaps the rack only: no page change, mannequin and outfit untouched.
Shoes and accessories: the same place and the same swipe, floating without hangers. Pants and shorts: clip hangers. Full Outfits: Look Rotation in the same place, same swipe.

## Rules
- The rack shows **the user's own clothes** (imported, test pieces, things they want to buy with a small mark). FORME's catalogue is not mixed in; an empty category offers "Explore sample clothes".
- **Tap = preview on the mannequin at once**, no question. Another tap replaces only that slot. "Wear This" keeps it (one undo step); leaving without it puts the old piece back. Save Look saves what is seen, preview included. Drag to the mannequin wears it.
- Selected piece comes forward and turns to the camera, neighbours part. Three to five visible. Stillness when nobody touches it.
- Tap a piece of clothing on the mannequin: the rack changes to its category and brings that piece forward.
- Empty: "No shirts yet." with "+ Add Your First Shirt"; words fit the category.
- **+ Add Clothes**: Upload a Photo, Take a Photo, Paste an Image, Paste a Shopping Link. Category recognised and correctable. Then only "Try It On" and "Save to Rack". No storage question, no long form; details can be edited later.
- A tried but unsaved piece lives until the user leaves; ask nothing, offer "Save to Rack".
- **Style Me**: Casual, Smart Casual, Streetwear from owned, available clothes, with locked pieces; wanted things are marked. Local rules, not called AI.
- **On Me** needs a photo the user has of themselves and a real try-on service. Until one is connected the switch says so in one sentence and stays on Mannequin. When it comes: only the user's own photo, adults only with a clear confirmation, everyday clothes only, consent before a photo leaves the device, delete at any time.

## Data
No clothing or look is deleted or changed. `place`, `home` and the layout stay stored but unread, so nothing is lost. Laundry becomes one line in a piece's details ("In the wash"), still respected by Style Me.

## Code
The project has no version history, so **do not delete files yet**. Stop importing the furniture (`src/three/closet`, `src/components/my-wardrobe`, storage pickers), and move what is unused to `archive/` (outside `src`, not built) once the new screen passes its test. Reuse: `src/three/wardrobe` (rail, hangers, sway), `src/state/wardrobe.ts` (preview, wear, drag), Look Rotation, SaveFit, TestCloset.

## Who
| Agent | Part |
|---|---|
| architect | `categoryOf`, rack list from the user's clothes, last category, preview rules, unsaved try, migration, redirects in state; tests |
| interior, now **rack** | `src/three/wardrobe`: rack beside the mannequin in one scene, spacing, forward and turn, swipe, clip hangers, floating shoes and accessories, reframing, tap on the mannequin's clothes |
| frontend | the one screen on desktop and phone, dropdown, bottom actions, add sheet, empty states, More, redirects |
| 3D | **unchanged top task: shape from the user's photo** (docs/TRY_ON_PLAN.md A2), also hanging on the rack |
| AI | unchanged: points and outline; then category recognition for Add Clothes |
| garments | button shirt, then football jersey and the rest; hang shapes matter now, folded shapes are cancelled |
| hard goods | rest shapes for a tray are cancelled |
| later: motion, creative, QA | swipe feel, design review, the test below |

## Test
Open, Shirts on the rack, swipe, tap (preview at once), Pants, tap, Shoes, tap, Save Look, reload; add a photo, Try It On, Save to Rack, reload; tap the mannequin's shirt; empty category; undo; drag. Desktop and phone. **While it is being built `/` keeps working:** build at `/rack-lab` first, then swap.

## 26 Dec 00:20, user request: paste a picture, get the piece
User's words: "i want like after i paste an image it will put here the shirt soemthing like that". Screenshot: docs/reference/p5-paste-to-piece.png (private). "Here" is the large 3D shirt at the left, beside the mannequin.
1. Ctrl+V anywhere on the main screen (also drop a file, or + Add Clothes on phones) takes the picture. Pasting into a text field stays normal.
2. At once the cut-out photo shows in that place with "Preparing your shirt"; no form comes first. Name, category and colour are guessed and can be edited afterwards.
3. It becomes a 3D piece in the same place and size as in the screenshot: the focused piece of the rack, full volume, turning a little, with its own photo as the cloth.
4. One Wear button puts it on the mannequin. Undo removes it. It is still there after a reload.
5. If the shape is uncertain, say so and offer to correct the points. Never swap in another garment silently.
Owners: screen and paste = rack screen agent; shape and cloth = photo agent; large focused piece = rack scene agent.
