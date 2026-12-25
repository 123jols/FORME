# Faithful clothes and Realistic Fit Check: plan
Brief: `docs/SPEC_TRY_ON.md` (18 sections). Highest engineering priority, together with the drawer path of wave 1. Rule above all others: **the user recognises their own garment at once.** The uploaded photo is the source; nothing redraws it.

## Decision
The identity of a garment is carried by **the photo itself, placed on our 3D garment** (system A), not by a generative model. That keeps every letter of a print, works from all sides, costs nothing and stays on the device. AI try-on (system B) adds natural drape in a still picture and is checked against the photo. This order follows from the research below: the best model we may use outputs 576×864 for a whole person, too little for small print, so the original artwork must be put back from the source anyway.

## A. Photo on the garment (first, every user gets it)
1. Mask and landmarks on the photo: collar centre, shoulder points, sleeve ends, armpits, waistband, hem corners, centre line. Suggested, then draggable by the user.
2. Each template garment carries the same landmarks on its front and back panels (written by the pipeline).
3. Warp the photo smoothly from landmarks to landmarks into the garment's own texture space at high resolution (up to 2048). Sleeves are warped apart from the body. Shading of the photo is flattened only gently, so washes and fades survive.
4. The print is also kept as its own layer (position, size, rotation, reset to original), so it stays sharp and with correct proportions. Folds and light come from our material on top.
5. Sides the photo does not show are filled with the cloth sampled from it, never with a copied print, and labelled "Back not photographed". A back photo replaces that.
6. Shape follows measures and landmarks (length, chest, shoulder, sleeve, leg opening) through the garment's own controls, never uniform scaling.
7. If no template fits, say so and show the cutout. Never a stand-in without saying it.

## A2. Wear whatever I add (user, 25 Dec 23:52: "fix it let me wear what i add image"). FIRST, before everything else in this plan
Every saved garment with a usable cutout can be worn at once, also when no template of its kind exists. This replaces step A7 for clothes; a cutout alone remains only for things that cannot be worn (a towel).
- **Shape from the photo**: a garment surface is built in the browser from the cutout's outline. Front panel from the photo, back panel from the same outline in plain sampled cloth (or the back photo), joined at sides, shoulders and sleeves with an opening at neck, hem, cuffs, waist. Not a flat card: it wraps the body with thickness and ease.
- **Placement**: photo points (collar, shoulders, armpits, elbows, cuffs, hem; for trousers waist, crotch, knees, hems) go to the body's joints. Sleeves and legs turn from their direction in the photo to the arms and legs of the mannequin, so a shirt with sleeves spread out hangs correctly. Size from measures if known, otherwise from shoulder or waist width and the fit.
- **Follows the body**: bound like other garments, with a few settling steps away from the body, light folds in the normals, material of the chosen fabric. Works with height, weight, pose, layers, turning, folded, hanging and capture.
- **Kinds**: tops with short or long sleeves, open and closed jackets, trousers, shorts, skirts, dresses. Shoes: nearest template with colour, labelled, or honest refusal. Hats, glasses, bags: flat pieces at their anchor may wait.
- **Label**: "Made from your photo. The back and sides are estimated." When a real template of the kind arrives, offer the better shape; never switch silently.
- **Failure is explained**, with the point editor to correct it: "Show us where the shoulders are."
- First case: the user's washed black long-sleeve button shirt, photographed from the front only.

## B. Realistic Fit Check
A real job with real stages; the old result stays until the new one is ready. Two makers behind one interface (`VirtualTryOn`, `EditorialImage` in src/ai/providers):
- **Studio render**, always available: our dressed mannequin rendered slowly at high quality in the browser (path tracing, e.g. three-gpu-pathtracer, MIT; check phone limits). Not AI, and labelled "Studio render".
- **AI try-on**, where a try-on service is connected: input is our own render of the mannequin, with pose points, region masks and depth from the 3D scene instead of guesses. One region at a time in layer order (trousers, top, jacket). Afterwards: everything outside the region is put back from our render, so body, head and other clothes cannot change; the original artwork is put back using the known texture positions, under the generated light and folds. If pose, head or text check fails, the result is discarded and the user is told, never shown as finished. Labelled "AI picture".

## C. Reconstruction
More photos improve the texture and the measures of the template (steps 5 and 6). A separate mesh from photos stays an unconnected adapter until a tested, licensed method exists.

## Research (25 Dec 2026)
| Model | Licence | Memory | Verdict |
|---|---|---|---|
| **FASHN VTON 1.5** (own readme, licence file and model card read) | code and weights Apache-2.0 | about 8 GB stated; weights 1.9 GB; 576×864; flat-lay and worn photos; tops, bottoms, one-pieces | **test this one** |
| its helper fashn-human-parser | NVIDIA SegFormer licence, not a normal open licence | 244 MB | avoid: use our own 3D masks |
| Leffa | MIT; base checkpoints to be checked (licence list) | not checked | second candidate |
| IDM-VTON, CatVTON, OOTDiffusion, FitDiT | CC BY-NC-SA 4.0 (licence list, repo pages) | CatVTON under 8 GB, IDM-VTON more than 18 GB by its maintainer | not for a product |
| StableVITON | no licence file | not checked | no permission |
| OmniTry | needs FLUX.1-Fill-dev, non-commercial | 28 GB or more | no |
| FLUX.2 klein 4B (general editing) | Apache-2.0 | 8 to 13 GB, sources differ | later, if FASHN fails |
| Google virtual-try-on-001 | paid service | none | optional adapter; about $0.06 a picture and retirement on 15 Mar 2027, both from third parties |
| FASHN hosted API | paid service | none | optional adapter; read price and terms first |
This PC: RTX 4050 with 6 GB, 16 GB RAM, about 2 GB free while building. Below the stated 8 GB, so it has to be tested, not assumed.

## Test before building B (AI engineer)
Own Python environment outside the repo (`~/.forme-tryon`), weights from the official Hugging Face page only, safetensors. Run on our mannequin render with pose points taken from our skeleton, half precision, parts moved off the card when idle. Answer with pictures: does it run in 6 GB and how long; does the faceless figure survive; are colour, shape and large print kept; does putting the artwork back look natural. If it fails here, the local service still ships for people with a larger card, with honest requirements, and Studio render carries the button.

## Shared identity
One `ClosetItem.id` everywhere (already our rule). Add to it: landmarks, warped textures per side, measures, and results by outfit hash. Rail, drawer, bag, lookbook, poster and photoshoot all use the same textures.

## Ten test garments (section 16)
Self-made or CC0 photos only, no brands. For each: source beside result, colour difference in the garment area, text read back by OCR, body outline unchanged, untouched regions identical. QA judges independently; numbers help to find faults and are never shown to users as an accuracy score.

## Who, in order
1. **Garments (5)**: landmarks on every template; a flat texture layout where front and back panels are whole; then fabric behaviour of section 08.
2. **AI (6)**: photo landmarks, warp, cloth fill, print layer; then the FASHN test; then the job and artwork restoration.
3. **3D (4)**: photo textures in the garment material; mannequin render with masks, pose and depth; Studio render.
4. **Architect (1)**: contracts, results by outfit, `src/lib/sizing.ts` to garment controls.
5. **Creative (2), Frontend (3)**: Scan My Clothes (quick and advanced), Reference Check, Realistic Fit Check screen with comparison slider.
6. **Security (9)**: photos leave the device only after consent for the named service; the local service listens on this computer only.
7. **QA (10)**: the ten garments.
`Fit Check` stays the quick turn and summary (docs/FIT_CHECK.md); "Realistic Fit Check" is the button beside it.
