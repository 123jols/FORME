# FORME design rules

A quiet room with one dressed figure in it. The clothes are the colour, the interface is ink on paper.
Before adding anything, ask what breaks without it.

## Set-up
- `<html className={fontVariables} data-appearance="porcelain">`, `fontVariables` from `@/app/fonts`. Page CSS imports `src/app/globals.css` only.
- Appearances: `porcelain`, `carbon`, `gallery`. Set `--outfit-tint` on `<html>` to the outermost garment's hex; the ground cross-fades by itself.
- Brand: `import { Wordmark, Mark, Icon } from "@/components/brand"`. Wordmark 16px high on desktop, 14px on mobile. App icons: `src/components/brand/app-icons`.
- Tokens are Tailwind classes: `bg-paper`, `bg-surface`, `text-ink`, `text-muted`, `border-line`, `font-display`, `text-small`, `px-gutter`, `z-panel`, `dur-panel`, `rule-t`.

## Palette
White room, black ink, and the clothes bring the colour. Studio white `#FFFFFF`, Porcelain `#F8F8F7`, Warm paper `#F2F1ED`, Mist `#EFEFEF`, Silver `#C5C5C5`, Stone `#AEAEAE`, Graphite `#303030`, Ink `#151515`, Carbon `#090909`. Espresso `#49372E` and Olive `#777967` are for posters and cloth, not for controls. Silver and Stone are never text: they fail contrast.

## The white studio (default)
A paper sweep so even that you notice the shadow, not the wall. `porcelain` is this room.
- Seen on screen, top to bottom: `#FFFFFF`, `#FCFCFC`, `#F8F8F8` at chest height, `#EDEDED` at the ankles, `#D8D8D8` at the front edge, `#C5C5C5` only inside the shadow. All neutral, no cream. No horizon line at any camera angle.
- Light: large overhead softbox, gentle key from the upper left, fill at half the key, a thin edge light so a white tee and a white head part from a white wall. White cloth must read at least 6% darker than the wall behind it, or it disappears.
- Shadow: a tight dark contact line under each sole (2 to 4 cm), then one soft shape falling back and right. No streaks, no visible samples, no hard end.
- Interface sits straight on the picture. Chrome that crosses the floor is ink, never white.

## Studio composition
Desktop, from 1024px:
- Bar: wordmark left; Studio, Wardrobe, Discover, Lookbook, Profile centre; Import fit and Favorites right.
- Look identifier top left on the `gutter` line, 40px below the bar: `Look 001` in `text-small text-muted`, `Brown Study` in `font-display text-title`. Nothing else in that corner. Garment categories live in the wardrobe, not in a second list here.
- The mannequin takes 75 to 82% of the canvas height and is centred in the space left of the divider.
- Outfit information, right: 280px wide, behind one 1px line in `--line` that runs from 40px below the bar to 40px above the controls and touches nothing. No surface behind it.
  A row per garment: name in `text-body`, colour and fit in `text-small text-muted`, 20px swatch at the right edge, rows parted by space (24px), no rules between them. The row opens that garment; the same column then shows its editor. It never becomes a second panel.
  Below the list, `Save look` as the one `.btn-solid`, Export as a word.
- Bottom centre: Rotate, Front, Side, Back, Pose, Body, Light, Compare, Breakdown as words.
- Markers: a 9px ink dot with a 1px white ring on each garment, shown on hover or keyboard focus only. The name appears beside it as plain text.

Phone: no divider. Look identifier top left at `text-lead` size on one line, figure at 68% or more of the height, category words and controls below it, outfit information in the drawer.

## Look rotation
Whole dressed figures on a shallow arc in the white room; you walk along the line and one steps forward. See `docs/reference/p1-look-rotation.png` for composition only.
| | Chosen | First neighbours | Second | Third |
|---|---|---|---|---|
| Height, of the canvas | 76% | 60% | 52% | 46% |
| Distance behind | 0 | 1.6 m | 2.8 m | 4 m |
| Blur (1440 wide) | 0 | 1.5px | 4px | 8px |
| Fade into white | 0 | 15% | 55% | 85% |
- The chosen look stands left of centre at 44% of the width when the information column is open, at 50% on a phone. Neighbours stay fully clear of it: at least a shoulder width of white between two figures.
- All feet follow the same floor. Perspective makes them smaller; never scale a figure in place.
- One pose per look, every figure turned up to 12 degrees toward the middle. Same body, same finish, so only the clothes differ.
- Drag moves the line directly; release eases to the nearest in 560 to 700 ms with no overshoot. The fade and blur follow position, not time. Arrow keys do the same.
- Identifier and information cross-fade in 220 ms after a new look has passed the half-way point. They never slide with the figures.
- Progress: a 1px `--line` track, 240px, bottom left on the `gutter` line; the current part is 2px ink. Current number and name above it (`003  Night Bus`, number in `measure`), the other numbers as `text-label text-muted` on the track. No dots, no arrows in circles.
- `Edit this look` is the solid button and the figure stays exactly where it is while the others fade out.
- In Carbon they fade into black. Reduced motion: cross-fade between looks, no travel.
- Phone: chosen figure 70% of the height, half of each neighbour cut by the screen edge.

## Composition
- The mannequin stands on the page ground, head and shoes always clear, never in a box, frame or card.
- Chrome sits at the edges on one shared margin (`gutter`). Wordmark, look identifier and progress line align to the same left line.
- Separate with space first, a hairline second, a surface change last. Only panels, sheets and dialogs have a surface.
- Each page has its own composition. Closet, inside Wardrobe: a rail of garments on the ground, uneven sizes. Discover: a paced editorial column with one large look at a time. Lookbook: spreads. Profile: a figure beside a ruled measurement list. Never the same grid four times.

## Type
| Use | Class |
|---|---|
| Everything you operate | Instrument Sans, `text-small` or `text-body`, sentence case |
| Look names, page openings | `font-display`, `text-title`; `text-display` at most once per page, never in the studio |
| Numbers with units | `measure` (Plex Mono, tabular); the dial uses `text-dial` |
| Garment names on posters | `garment-label`, the only capitals in the product |

Two sizes per region. Weight 400, or 500 for the one current thing. Nothing under 11px. Bodoni never below 24px: its hairlines vanish.

## Controls
- A control is a word: `.btn`. Current state is a 1px underline, not a filled chip.
- `.btn-solid` once per screen, for the action that finishes the job. In the studio that is Save look, in the wardrobe Wear this.
- `Icon` only where a word will not fit; always with an accessible name. Do not wrap icons in circles or squares.
- Hit area 44px (`min-h-hit`) even when the ink is small. Radii 0 to 3px; only the mobile sheet has 10px.
- Inputs are a line (`.field`), with a visible label above.
- Swatches are 20px squares showing the real garment colour, current one with a line below it.

## Panels
- The studio's right column (280px) holds outfit information, and swaps to the editor for a selected garment or the body. Name first, then colour, fit, fabric, then details. No headings that repeat the control below.
- Mobile sheet: three stops, and the stage reframes with `setInsets` so head and shoes stay visible.

## Motion
Garments fade or move, they do not bounce. 140ms micro, 220 control, 320 panel, 560 scene, 800 editorial, `--ease-out` in, `--ease-in` out. Nothing loops while idle. Under reduced motion, swap at once.

## Words
Plain and short: "Import fit", "Save look", "Nothing saved yet". Say what an estimate is ("about PHP 1,200"). No exclamation marks, no slogans in the workspace. Empty states: one sentence and one action.

## Do / don't
| Do | Don't |
|---|---|
| Large garment cut-outs on bare ground | Thumbnails in rounded tiles with borders |
| `Look 001`, `Brown Study`, `5 pieces` stacked in the corner | Stat tiles, badges, counters |
| Hairline list with real content | Card grid with icon, heading and paragraph |
| One contact shadow, under the shoes | Drop shadows on interface |
| Solid grounds from tokens | Gradients, blur, glass, glow |
| Leave the empty half empty | Fill it with help text |

## Poster
`src/components/poster`: `createPosterConfig` -> `collectAssets(stage, config)` -> `solveLayout` -> `renderPoster` / `exportPoster`.
`PosterConfig` is plain JSON and may be stored. The live breakdown animates the rectangles and points from `solveLayout`, so screen and export always match.
Connector lines stop at the silhouette. They enter it only for a piece worn inside another, in one straight last stroke that ends in a dot.

## The wardrobe
A stockroom at closing time: one rail, one light, the figure waiting on the right. It is the studio, not another page. The floor, the horizon and the wordmark do not move when it opens.

### Light and ground
Values are sRGB as seen on screen, with nothing between wall and floor but a soft sweep. Key light always from the upper left, over the rail, so rack and figure share one shadow direction.

| | Porcelain | Graphite | Carbon |
|---|---|---|---|
| Wall / floor | The white studio above | `#6E7276` top to `#A9ACAE` low / `#C9CBCC` floor | `#111111` / `#090909`; no floor for Float |
| Key | 2 x 3 m softbox, 5400 K, 55° high, 45° left | 1.5 x 2 m softbox, 5600 K, 50° high, 50° left | 0.6 x 2 m strip, 4800 K, 60° high, 60° left |
| Fill : key | 1 : 2 | 1 : 4 | 1 : 9 |
| Rim | None | One strip behind right, 0.5 of key | Two strips behind, 1.2 of key, 5000 K |
| Floor shadow | 20%, neutral grey, 40 cm soft | 32%, neutral, 25 cm soft | A low pool of light under the piece, shadow inside it |
| Interface | `data-appearance="porcelain"` | Carbon's light ink above, `#151515` over the pale floor; 4.5:1 checked on the rendered wall | `data-appearance="carbon"` |

- White must stay below clipping and black leather must still show its grain in all three. Check with the white tee and the leather jacket before anything else.
- Changing light takes `--dur-scene`; intensity and colour cross-fade together, garment albedo never changes.
- No coloured rims, fog, bloom or visible lamps. Carbon is dark, not neon.

### Rail and hangers
- Rail: 25 mm round tube, satin stainless with a fine horizontal brush. Metalness 1, base `#C9CBCC`, roughness 0.28, anisotropy along the tube. It runs from edge to edge, passing about a metre behind the figure. No stand, no end caps in view.
- Rail height: a third of the way down the frame, as in reference 5. Air above it, hems well clear of the floor, and one long soft shadow lying detached on the ground below.
- Hangers: matte black, 42 cm wide, 9 mm wire-thin shoulder with a slightly broadened end; base `#1A1A1A`, roughness 0.55. Hook in the rail's metal. In Carbon use base `#3A3A3B` so the shoulder line still reads. One hanger design only, no logo, no wood. Trousers hang by the waistband from a black clip hanger of the same family.
- Resting pieces stand 62 to 72° away from the camera, so sleeves and thickness show, 14 to 18 cm apart. Vary each by up to 4°. A perfectly even rack looks computed.

### Emphasis on the selected piece
Position first, light second, size last. Never an outline, a glow, a plate or a tinted background.
1. It turns to 8° from the camera (0° only in inspect) and comes 35 cm forward.
2. Neighbours part to 1.6 times the normal gap, next pair 1.2 times. They keep their angle.
3. A spot follows it: +35% key. Everything else falls to 70% (55% in Carbon), over 320 ms.
4. Hover does a third of all three. Focus by keyboard looks the same as hover, plus a 1px underline on the caption title.
Depth of field: background pieces may soften slightly in inspect only.

Float (hoodies): centre piece 1.0, neighbours 0.78 and 60 cm back, turned 35° inward on the left and showing the rear three-quarter on the right. Hoodies are boxy and cropped, sleeves full and gathered at the cuff, the hood upright and hollow; matte cloth, soft rim, no floor in Carbon (reference 7).
Trousers: one big pair in front with one foot forward, two turned pairs behind at 0.82, camera at knee height, over plain white sneakers. The inside of the waistband shows; heavy folds, cloth stacking on the shoe (reference 6). Shoes: camera 12° above the floor, pair 4 cm up. Accessories fill 45% of the display height at most; small things look precious with air around them.

### Caption
Four lines at most, directly on the ground. Plain text, no panel.

| Line | Style | Colour |
|---|---|---|
| `01 / 12` | `measure text-label` | muted |
| Washed heavyweight tee | `font-display text-title` | ink |
| Charcoal, 280 GSM | `text-small` (GSM only if the data has it) | muted |
| Fits as words, current one underlined | `text-small` `.btn` | ink |

- Swatches (20px squares) sit under the material line, 8px apart, inside 44px hit areas.
- **Desktop:** bottom left on the `gutter` line, last baseline on the same line as the wordmark's left edge and the bottom controls; at most 320px wide. Categories are words at the top centre, current one underlined. Previous and next are the words' equal: two `Icon` arrows with the counter between, bottom centre of the display area. `Wear this` is the only `.btn-solid`, bottom right; Compare and Save look are words to its left.
- **Phone, browse:** display on the top 55%, figure right of centre below it. Name and counter in one row above the category words, swatches in the next, `Wear` full width at the bottom within the safe area. Fits appear only in fit mode.
- **Phone, fit:** the figure fills the frame, one 88px strip of bare cut-outs below. Selected cut-out at full strength, others at 55% opacity.
- **Phone, inspect:** only the piece, a close control, and Front, Back, Detail as words.
- The title cross-fades in 140 ms once the piece settles; it never types, slides or counts.
- Compare is held down, and the word changes to "Before" while held.

### Do / don't
| Do | Don't |
|---|---|
| Let hems and sleeves overlap on the rail | Give each garment its own tile of space |
| Cut the first and last piece at the frame edge | Fit all pieces neatly inside |
| Keep the display's lower third free for shadow and caption | Put a tray or bar behind the caption |
| Hide the split handle until the pointer is near it | Draw a divider line |
