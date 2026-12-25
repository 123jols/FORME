# Fit Check and the test closet (user request, 25 Dec 2026)
The user calls FORME "a fitcheck" and wants 5 tops, 5 pants and 5 of everything else in their drawers to test it. Chosen by the lead from docs/reference/p4-casual-streetwear.png (private reference: learn cut, colour and cloth; no logos, prints, photos or faces from it).

## The 25 pieces
| Group | Pieces | Made from |
|---|---|---|
| Tops | cream polo with thin black tipping · white long sleeve (worn under a tee) · cream knit henley · light blue shirt, worn open · navy short-sleeve shirt | new: `polo-tipped`, `longsleeve`, `henley-knit`; one button-shirt pattern in long and short sleeve: `shirt-blue`, `shirt-navy-short` |
| Pants | black baggy jeans · light blue baggy jeans · olive cargo pants · taupe wide trousers · black long denim shorts | `wide-denim` in two washes; new: `cargo-olive`, `trousers-taupe`, `denim-shorts` |
| Jackets | brown leather jacket (done) · beige overshirt · charcoal wool short jacket · black zip blouson · grey hoodie | overshirt from the shirt pattern: `overshirt-beige`; new: `jacket-wool-charcoal`, `blouson-black`; `hoodie` from the rail set |
| Shoes | white low sneakers · grey suede sneakers · black loafers · running shoes · slides | existing `court-sneakers`, `retro-sneakers`, `loafers`, `tech-sneakers`, `slides`, with fitting colours |
| Accessories | black crossbody bag · cap · silver watch · silver chain · wired earphones | `crossbody-black` (in progress), the rest exist |
Besides these: the `green-33` fit, which comes first.

## Test closet
One press saves the pieces that exist to their places (tops in drawers, pants in the pants drawer, jackets on the rail, shoes in the cabinet, accessories in the tray). Each is marked as a test piece, is shown with that word in its details, behaves like an owned piece so every feature can be tried, and is left out of money and wear statistics. Pressing again adds only what is new. "Remove test pieces" takes all of them out in one undoable step and never touches the user's own things. Link: `/wardrobe?test=1`, which asks before saving. Not shown to other users as if it were their closet.

## Fit Check
The main action in the studio once something is worn. The interface steps back, the mannequin makes one slow full turn (about 6 s, drag takes over at once, reduced motion shows front, side and back instead), then a quiet summary: the outfit list, what is owned, what is still to buy with known prices only, and for each open question one honest line (nothing on the feet yet, a piece is in the laundry). Three choices: Wear today (logs the day after confirmation), Save, Change something. No score, no rating, no comment on the body.

## Who
Architect: `sample` mark on ClosetItem, seed and removal actions, fitCheck summary as a pure function. Frontend: button, summary, test closet link. Motion: the turn. 3D: smooth full turn at budget. Garments and hard goods: the pieces. QA: a journey with the test closet on desktop and phone.
