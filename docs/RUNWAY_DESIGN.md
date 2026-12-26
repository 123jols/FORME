# Runway, sign in and signup: design
Owner: creative. Content, words and order come from `docs/ONBOARDING_PLAN.md`; general rules from `docs/DESIGN.md`. CSS pixels unless said otherwise. Numbers are the target; 3D may tune the camera by 5% on the real figures.
Phone means under 700 wide, tablet 700 to 1023 or any portrait, desktop from 1024 in landscape. H = `100svh`, W = width, G = gutter (16 phone, 24 tablet, `--gutter` desktop).

## What the references teach
| Seen | Used here | Not used |
|---|---|---|
| Runway video (all 13 s): five clear figures, one or two ghosts, true overlap at the sides. Side figures almost as tall as the front one, softness rises outward. One look per step in 0.7 to 0.9 s, fast start and long settle, no bounce. Ground and big word change together. On selection the rest pale out where they stand while the figure slides over | Overlap, feet on one floor, tone-on-tone word, long settle | Its frame, a new word per look, saturated grounds, thumbnail strip, black panel |
| Studio video (7 s): white room, detached soft shadow, thin progress line with number and name | Progress line, shadow, quiet type | Shop column, plus buttons |
| Clothes video (9 s): one full slow turn, light wall, cloth with real weight, white shoes parting from a white floor | Turn speed for step 6, cloth volume | Halo, chrome face, graphics |
| Control templates (three screenshots): one object, one sentence, one black button; ruler ticks under a fixed mark | Wheels and ruler of step 4 | Glow, colour |

## Scene
One floor, metres. The front place is the origin, the camera looks along -z.
- **Camera:** always 5.00 m away and 1.05 m high, level (use lens shift, never tilt). Only the lens changes with the screen, so one set of pictures fits all.
- **Place** of a look at angle t: `x = a sin t`, `z = -2.20 (1 - cos t)`. Nine places, 40 degrees apart. `t = (i - index) * 40`, wrapped to -180..180.
- **Size** follows by itself: `s = 5 / (5 - z)`. Never scale a figure by hand.
- `a` in metres: desktop 1.90, tablet 1.31, phone `min(1.35, 0.47 W / (0.583 ppm))`.
- ppm = pixels per metre at the front = (feet - crown) / 1.80. A shorter body stands lower, with its feet on the line.

| Look at | Size | Behind | Softness* | Mixed to wall colour, desktop and tablet | Phone opacity |
|---|---|---|---|---|---|
| 0 | 1.00 | 0 | 0 | 0 | 1 |
| 40 | .907 | .51 m | 1.5 px | 0 | 1 |
| 80 | .733 | 1.82 m | 4 px | 25% | 0 |
| 120 | .602 | 3.30 m | 7 px | 65% | 0 |
| 160 | .540 | 4.27 m | hidden | 100% | 0 |

*Blur radius on a picture for H = 900; scale with H. In between, interpolate by angle, never by time.
"Mixed to wall" recolours the figure and keeps it solid: with plain transparency the word shows through bodies. Without WebGL plain opacity is acceptable.

| Screen | Crown y | Feet y | Figure | ppm | Lens** | Front x | Neighbour centre | Neighbour feet y |
|---|---|---|---|---|---|---|---|---|
| 390x844 | 76 | 548 | 56% H | 262 | 56 mm | 195 | 195 ± 183, half cut off | 522 |
| 360x800 | 76 | 504 | 54% | 238 | 54 mm | 180 | 180 ± 169 | 481 |
| 390x664, browser bars open | 76 | 432 | 54% | 198 | 54 mm | 195 | 195 ± 156 | 413 |
| 834x1194 | 112 | 900 | 66% | 438 | 66 mm | 417 | 417 ± 334 | 857 |
| 1440x900 | 96 | 748 | 72% | 362 | 48 mm | 893 | 893 ± 401 | 713 |

**As `StageCamera.focal` in `framing.ts` (36 mm long side): `18 or 12 / (H / (ppm * 10))`, 18 in portrait, 12 in landscape.
Rules: phone crown 76 + safe top, feet H - 296 - safe bottom (H - 232 below H 700). Tablet crown 112, feet H - 294. Desktop crown .107 H, feet .831 H, front x .62 W.
Desktop text zone: a figure whose centre is left of (column right edge + 8) is invisible, right of (+ 84) fully there, linear between. So the second neighbour on the left disappears and the right side runs off: 5 figures at rest.

**Pictures**, five per look, never mirrored (bag and watch keep their side): front sharp; left and right place seen from the camera, softness 1.5; left and right far, softness 4 (GPU or CSS adds the rest). Every figure turns 12 degrees toward the centre at 40, 20 degrees from 80 on. Within a step cross-fade front and side picture from t = 14 to 26 degrees. Heights: front 1100 px, side 700, far 360. Load order: front, both sides, next two in the drag direction, then the rest.
**Live swap:** 120 ms cross-fade, only after the runway is at rest and the live body has all its clothes. Never while a finger is down.
**Light and shadow:** the white studio of DESIGN.md. Contact line under each sole, one soft shape back and right, 22% ink at the front, 12% at 40, 6% from 80. No reflection, no drawn ring.

## Colour
Tokens `--look-N-wall`, `-floor`, `-word` (N = 1..9). Screen root sets `--runway-wall`, `--runway-floor`, `--runway-word`, mixed by angle: `color-mix(in oklab, var(--look-1-wall), var(--look-2-wall) 40%)`. When dragging they follow the finger; do not add a CSS transition. The wall is flat down to 36% of the figure's height above the feet, then eases into the floor at the feet. No visible horizon.

| | Look | Wall | Floor | Word | Ink | Muted | Line, focus outline | Error |
|---|---|---|---|---|---|---|---|---|
| 1 | Brown Study | `#F7F2EC` | `#E8DED3` | `#DCCDBE` | 13.8 | 5.1 | 3.4 | 5.8 |
| 2 | Sunday Coffee | `#FAF8F0` | `#EDE8DA` | `#DFD8C4` | 14.9 | 5.6 | 3.7 | 6.3 |
| 3 | Green 33 | `#F0F4EF` | `#DCE4DB` | `#C6D3C6` | 14.1 | 5.2 | 3.5 | 5.9 |
| 4 | Tokyo Uniform | `#F3F4F5` | `#E1E3E5` | `#CDD1D5` | 14.2 | 5.3 | 3.5 | 6.0 |
| 5 | Quiet Luxury | `#F7F1E3` | `#E9DEC6` | `#DCCCA9` | 13.7 | 5.1 | 3.4 | 5.7 |
| 6 | Midnight Archive | `#ECEDEE` | `#D9DBDD` | `#C3C6CA` | 13.2 | 4.9 | 3.2 | 5.5 |
| 7 | Soft Minimal | `#FBF3EA` | `#F0E2D3` | `#E4CFBA` | 14.4 | 5.4 | 3.5 | 6.0 |
| 8 | Cobalt | `#EDF2F8` | `#D8E1EC` | `#BDCDDF` | 13.8 | 5.2 | 3.4 | 5.8 |
| 9 | Cebu Summer | `#F6EFE2` | `#E6D9C3` | `#D6C3A3` | 13.1 | 4.9 | 3.2 | 5.5 |

Ratios are on the floor colour, the darker one; `tokens.test.ts` checks both and the half-way mixes. White on the ink button is 18.3. The word is decoration (`aria-hidden`), and no text may sit on it: muted text fails there.
The runway is always light: set `data-appearance="porcelain"` on `/welcome`, sign in and signup. The tint stays through sign in and step 1, then goes to the plain white studio in 560 ms at step 2, where a body must be judged without colour.

## Get Started
Layers from the back: wall and floor, word, far pictures, side pictures, front (picture or live), interface.
| | Phone | Tablet | Desktop 1440x900 |
|---|---|---|---|
| Wordmark, ink | 14 high at G, 21 | 16 high at G, 28 | 16 high at G, 24 |
| Large FORME (the `Wordmark` paths) | x G, y 52, W - 2G wide (358 x 82) | y 72, W - 2G wide | x 9% W, y 9% H, 82% W wide (1181 x 270) |
| Selector | G to W - G, 44 high, 240 above the bottom | same, 182 above the bottom | 360 wide, centred under the front figure, 40 above the bottom |
| Headline, two lines, Bodoni | 30/31, 12 under the selector | 37/38, left | 46/48, left column 360 wide |
| Sentence | 13/18, ink-soft, 8 below | 15/22, 12 below | 15/22, 16 below |
| Get Started, `.btn-solid`, `--cta` 52 high, 15 px | full width, 16 below | 328 wide, right, level with the headline | 220 wide, 28 below |
| "Already have an account? Sign in", "Explore as guest", 13 px, 44 high | one row, left and right; 8 + safe bottom | one row under the button | one row, gap 24; 40 above the bottom |

- Classes: `text-headline font-display`, `text-small`, `text-body`, `h-cta`, `max-w-form`. "Your proportions." is 356 wide at 46: never let it break.
- H below 700: leave out the sentence, headline on one line at 24 px (it needs about 300). W below 340: the two links go on two rows.
- **Selector:** `01 / 09` in `measure` 13, 12 gap, the name in 15, on one line; 8 above the bottom edge a 1 px `--line-strong` track in nine equal parts, the current part 2 px ink and moving with the angle. Each ninth is a button over the full 44 height, "Look 2, Sunday Coffee". No dots and no thumbnails. Arrows only on desktop: two 44 px `Icon` buttons at both ends of the track.
- Number and name change when the angle passes half-way: 220 ms cross-fade, in place. Announce politely once at rest.
- While it turns by itself, `Pause` (13 px word, 44 high) stands top right at G. After the first touch it is gone for good.
- The whole runway above the selector takes the drag; vertical movement is left to the page. Hover on desktop: the neighbour loses its softness in 220 ms, nothing else.

## Sign in and account screens
Phone and tablet: figure behind, form in a sheet from the bottom: `--raised`, 10 px top radius, no shadow, no handle, G inside (tablet: 440 wide, centred). Desktop: no sheet; the same 360 column at the left, vertically centred, straight on the wall. The figure stays at .62 W.
- Header, 56 high: `Back` left, wordmark centred. No large word.
- Camera: phone 3.45 m, ppm 380, crown at 72, so the sheet covers it from the thigh down. Desktop 4.55 m, ppm 398, crown 64, feet 780. Tablet 4.2 m, crown 88.
- Phone sheet, top to bottom: 24, "Welcome back." 30/31, 4, "Your wardrobe is waiting." 13/20 muted, 20, email 62, 12, password 62 with `Show` as a word at its right end, `Forgot password?` 44 at the right, 4, Sign in 52, 4, "New to FORME? Create an account" 44, 8 + safe bottom. In total 391: its top is at 453 on 390x844 and 409 on 360x800.
- A field: label 13/18 above, `.field` 44 with 16 px text (smaller makes iOS zoom). Error 13/18 danger below its field, the sheet grows. Google and Apple, only when configured: two outlined 44 px buttons side by side, above "New to FORME?".
- **Keyboard open** (V = `visualViewport.height`): sheet bottom sits on the keyboard, height `min(content, V - 56)`. Gone: the sentence, "New to FORME?", provider buttons. Title 19/24 on one line, padding 16. Content 290, so with V = 500 its top is at 210 and head and shoulders stay in view. The solid button sticks to the sheet's bottom edge; fields scroll above it with 72 px scroll margin. The camera does not move. No automatic focus on touch screens; on desktop focus the first field.
- Forgot, Reset, Verify: same sheet, one title, one sentence, one field or none, one button. Verify shows the address, `Send again` and `Use another address` as words.
- Without a server the sheet says so in one sentence and its solid button is "Continue as guest".

## Six steps
Frame for all: header 56 with `Back` left and `02 / 06` (`measure` 13) right, and under it a 1 px line that fills smoothly from step to step (the user asked for an animated progress sign). Title `text-headline`, sentence 15/22 (13/18 on phones). One solid button at the bottom, the skip words 44 high under it. Desktop: title, controls and button in the left column (360, bottom 40), figure at .62 W, crown .107 H, feet .86 H.
"Sheet" y-values are for 390x844 without safe areas; on 360x800 the stage loses the 44.

| Step | Stage on a phone | Below or sheet | Keyboard open |
|---|---|---|---|
| **1 Get acquainted** | As in sign in, the look from Get Started | Sheet from 427: title 31, sentence 20, three fields 62 with 12 between, terms row 44 (24 px square box, two links), Create Account 52 | Title 19/24, content 366, top 134 at V 500; terms and button stay together at the bottom |
| **2 Mannequin** | Title under the header (64 to 118). Three figures on a smaller ellipse, a .84, b .90, 120 apart, all in view: crown 150, feet 590, ppm 244, the others at 195 ± 140 with size .79 | Names Female, Male, Neutral as words at 612, current underlined; Front, Side, Back at 656; Customize My Mannequin 724; Use Default 780 | None |
| **3 Silhouette** | One live body that morphs, crown 140, feet 600, ppm 256 | Starting shapes as one sideways row of words at 624, centre one 19 px ink, others 15 muted, snap to centre; hairline ticks under it; Continue 724 | None |
| **4 Measurements** | Title on two lines, 64 to 126, sentence to 148. Figure at x .42 W, crown 196, feet 520, ppm 180. Height ruler at the right edge from floor to 2.1 m (y 142) with the same ppm: the reading line touches the crown. It is the height control; hit width 72 | Weight wheel 88 high at 536, number in `text-dial`, unit words cm, ft, kg, lb at its right; `Fine-tune my body` 44; note 13/18; Save My Measurements 724; I'll do this later | Typed number: the sheet shows this one field and `Done`, over the wheel; the figure stays |
| **5 Style** | Crown 72, feet 356, ppm 158, full figure: clothes are the point | Sheet from 376: title 31, sentence 18, sixteen styles as words in two columns, rows 44, scrolling, last visible row cut in half; then fixed: the four fits in one row 44, Create My First Look 52, Skip for Now 44 | None |
| **6 Meet your FORME** | Whole screen, no header. Crown 96, feet 640 | "Meet your FORME." at 672, sentence, Enter FORME 744, `Try Another Look` and `Edit My Mannequin` in one row 796. During the reveal only `Skip`, top right | None |

- Step 2: base layer only, matte porcelain; on desktop a 1.30, b 1.20. Drag on the front figure turns it, drag beside it changes the mannequin.
- Step 4 fine-tune: the wheel area becomes a list of regions as words (one row, sideways), then its wheel. The guide is a 1.5 px ink ring that follows the body at that height and is drawn only in front, with the value in `measure` 13 at its right end. The camera frames the region (waist or close) in 600 ms. `Compare` is held down: before, and on release, after. A held value is named in one sentence under the wheel.
- Step 5: chosen = ink with a 1 px underline and a 6 px ink square before the word; not chosen = ink-soft. No tiles, no pictures of strangers.
- Desktop step 5: styles in two columns of eight rows of 36 in the left column, everything visible, no scrolling.

## Transitions
Curves: `out` for things arriving, `in` for leaving, `inOut` for the camera. Reduced motion: every line becomes one 200 ms cross-fade, no travel, no orbit.

| Moment | ms | What moves |
|---|---|---|
| Opening, once | 1100 | 0 to 300 studio light rises from white; 100 to 700 front figure fades in at its place; 300 to 900 the pairs at 40, then 80, come 12 degrees along the curve into place; 500 to 900 the word; 700 to 1100 interface. Buttons work from 0; any touch ends it at once |
| Idle, first visit | | 4 degrees a second, starts 2.5 s after the opening. Live swap is off while it turns; on stop it settles to the nearest |
| Drag | | One neighbour distance (183, 169, 334, 401) = 40 degrees, 1:1, no lag |
| Release | 450 to 700 | Critically damped, starts at the finger's speed. Up to three looks per throw. 450 for under a quarter step, 700 for one step or more |
| Neighbour, arrow, key, selector | 600 one step, 700 more | `inOut`, shortest way round |
| Button press | 120 | Opacity 1 to .6 for words; the solid button darkens. No scaling |
| Get Started or Sign in | 900 | 0 to 220 interface out. 0 to 560 neighbours go on outward along the ellipse by 60 degrees and are gone by 480. 0 to 320 word out. 120 to 860 camera moves in (740). 560 to 900 sheet rises 24 px and fades in (fields 40 apart, 240 each). Fields accept input from 560. `Back` plays it in reverse in 600 |
| Focus on a field | 180 | Line to ink. Sheet follows the keyboard in 250, same curve |
| Step to step | 420 | Old words out 140; stage and tint 420; new words in 220, from 160, 8 px in the direction of travel. The figure never leaves the picture |
| Step 1 to 2 | 420 + 600 | Clothes fade off to the base layer, then the other two mannequins walk in along the ellipse |
| Mannequin choice | 560 | Runway turn by 120 degrees; tint does not change |
| Starting shape | 500 | The body morphs, feet and camera fixed; clothes settle afterwards |
| Wheel or ruler | live | Body follows each tick; release snaps in 220 |
| Style or fit chosen | 220 + 420 | Mark at once; the changed pieces cross-fade, others do not |
| Reveal, step 6 | 3000 | 0 to 400 light to the front; 300 to 700 top; 600 to 1000 trousers or skirt (the user's order); 900 to 1300 outer piece; 1200 to 1600 shoes and accessories; 1400 to 2700 camera orbits from -35 to +20 degrees and back to 0, once; 2600 to 3000 words. If clothes are late, the figure waits in the base layer and says "Dressing"; the clock does not run on |
| Enter FORME | 700 | The same live figure moves to its Home position (camera `inOut`), words out 200, Home interface in from 420. No cut, no page flash: the stage must not unmount |
| Signed in | 700 | Same as Enter FORME; unfinished signup goes to its step instead |

## Check before "done"
Squint: one figure, one word, one black button. A white tee parts from the wall in looks 2 and 7. At 390x844 the front sleeves do not touch the neighbours. The word can be read, with a head in front of it, never two. No text on the word. Head and shoes are clear at rest on Get Started and steps 2 to 6.
