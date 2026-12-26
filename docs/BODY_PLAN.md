# Personal body studio (user brief, 26 Dec 2026)
For women, men and people who want neutral or free proportions. Everything earlier stays: one rack, upload = add, press = wear, white studio, medium effort.

## Decisions
- **One parametric body.** public/assets/body is MakeHuman (CC0): one mesh, 53 joints, linear morphs, and a solver (src/three/body/solver.ts) that hits requested centimetres. Female, male and neutral are three starting points of it, built from MakeHuman's own female and male targets, not from a scaled male. Clothes already follow this mesh, so every garment fits every model and only one body is ever loaded.
- The female body gets its own posture, shoulder, ribcage, waist, hip and hand targets, reviewed as carefully as the male one. Faceless, smooth, no anatomical detail, dressed in a plain fitted base layer while the body is edited.
- Choosing a mannequin sets a starting point. It is never called gender, never asked for, never limits clothes or styles.
- Set measurements beat estimates. An impossible mix is held at the nearest possible body, and the interface says which value was held.
- Morphing is live; clothes settle when the hand lets go. Nothing scales uniformly.
- Measurements and photos are private: kept on the device, synced only to the person's own account, never in shared looks.

## Models and starting shapes (all editable, neutral words)
Female: petite, slim, regular, athletic, hourglass, pear, apple, rectangle, inverted triangle, curvy, plus, custom.
Male: slim, regular, athletic, muscular, broad shoulders, stocky, plus, custom.
Neutral: straight, relaxed, athletic, broad, soft, custom.

## Measurements
Quick: model, height, weight, starting shape, preferred fit.
Upper: shoulder, chest, bust, underbust, upper chest, neck, upper arm, forearm, arm length, wrist. Middle: waist, waist position, torso length, abdomen, ribcage. Lower: hip, high hip, thigh, knee, calf, ankle, inseam, leg length, foot length, shoe size. Proportions: shoulder slope, leg to torso, volume distribution, muscularity, posture.
A measure is offered only when the solver really moves the mesh by it. cm, in, ft, kg, lb.

## Screens
1. **Create your mannequin** / "Personalize your fit.": Female, Male, Neutral on the white studio, swipe between them, chosen one steps forward, one action "Customize My Body". Previews are pictures; one live body.
2. **My Body** (`/body`): mannequin, ruler, regions Overview, Upper Body, Waist, Hips, Legs, Posture; a thin tape drawn around the region being changed; wheels plus typed numbers; Undo, Redo, Reset, Compare (before and after), Save My Body; can be turned.
3. **Photo Assist**, optional: front and side photo, fully clothed, plus height. On the device only. Estimates are shown as estimates, confirmed or corrected by the person, photos dropped afterwards. No claim of exactness.
4. **Profiles**: several bodies with measurements, finish, preferred fit, pose, camera, linked looks. Switching never touches the wardrobe.
5. **Styles**: Korean casual, Japanese streetwear, minimalist, clean girl, old money, quiet luxury, Y2K, coquette, soft feminine, elegant, vintage, modern streetwear, sporty, smart casual, business casual, university, tropical, custom. Several at once. Used by Home, Style Me and Discover. Never guessed from the body.

## Clothes
Rack categories follow what the person owns: shirts, blouses, pants, jeans, skirts, dresses, jackets, hoodies, shorts, shoes, bags, accessories, favorites. A category without clothes is left out, except the eight main ones.
New shapes, in this order, because one pattern gives several pieces: fitted and baby tee, tank and camisole; mini, midi and maxi skirt; slip, midi and shirt dress; blouse; cardigan; cropped jacket, blazer, trench; high-rise straight and flared jeans; ballet flats, Mary Janes, sandals, heels; shoulder bag; scarf.
Fits: fitted, regular, relaxed, oversized, extra. Rise: high, mid, low. Length: cropped, full. Tucked or not.
Looks, shown only when every piece exists: Sunday Coffee, Soft Minimal, Tokyo Casual, Cebu Afternoon, Quiet Luxury, Korean Streetwear, Gallery Date, Campus Fit.

## Sizes when shopping
Compare the seller's own size chart with confirmed measurements. Words about room and length only ("more room around the hips"). Missing dimensions are named as missing, never invented. No promise of fit.

## Test (all on rendered pictures, desktop and phone)
Create female, set height and weight, then waist, bust, hip each alone, leg length, shoulder; save, refresh, still there; upload a shirt, it hangs, press, she wears it; wide jeans; a dress; several profiles; compare sizes; switch model with the clothes kept; poster. Two people with the same height and weight and different measurements must look different.

## Order
1 architect: types, state, migration. 2 3D: female, male, neutral, more measures. 3 frontend: the two screens. 4 garments: fit on the three bodies, then new shapes. 5 AI: Photo Assist. 6 motion, performance, QA.
