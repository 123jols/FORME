# Opening runway, accounts and signup (user brief, 26 Dec 2026)
Everything earlier stays: one chrome rack, upload = add, press = wear, no drawers, white studio, body plan (docs/BODY_PLAN.md). Medium effort for every agent.
Order: the jeans, then the three mannequins, then this. Work here that needs neither may start now.

## References (study principles; copy no brand, layout, logo or asset)
Runway, new: https://ph.pinterest.com/pin/1082693566764742879/ (nine looks, chosen one in front, neighbours at depth on a curve, big type behind, small selector, background follows the look).
Studio: https://ph.pinterest.com/pin/997899229959367133/ . Clothes: https://ph.pinterest.com/pin/900790362959929289/ . Controls: https://github.com/bryllim/swiftui-app-templates

## Decisions
- **Runway = an ellipse on one studio floor.** One shared angle places all nine; the front place is always the chosen one. True perspective, own size, feet on the floor, soft contact shadows, no drawn platform, seamless loop both ways.
- **One live mannequin, the rest pictures.** The front one is the real 3D body. Neighbours and far ones are pictures with transparency, rendered by our own engine from the same bodies and clothes at several angles, softened in advance for depth. No live full-screen blur. Picture and live body swap at rest, matched in size, light and position. Desktop shows 5 to 7, a phone the front one and parts of its neighbours. Without WebGL the pictures alone still work.
- Drag follows the finger, release carries on by its speed, slows, and settles on the nearest look (450-700 ms), no bounce. Also: press a neighbour, arrows, keyboard, selector. Slow idle turning for first-time visitors only, stops at the first touch, has a pause button, off with reduced motion.
- Usable before every picture has loaded. No invented waiting. Opening 800-1400 ms, interruptible, once; returning people go straight in.
- The look behind "Get Started" is kept as an optional style hint. Never used to guess gender or body.
- **Accounts are real or not offered.** Google and Apple appear only when configured. Where there is no server (the static site), Sign in and Create account say so plainly and guest use goes through the same steps from 02, saved on the device.
- Sample clothes on the runway and in the first look are never recorded as owned.
- Passwords never leave the form except to the auth service, are never kept in onboarding progress; measurements and tokens never reach logs or analytics.

## Nine looks
01 Brown Study: male; chocolate oversized leather jacket, white heavy tee, light-wash wide denim, white retro sneakers, silver watch. Warm porcelain.
02 Sunday Coffee: female; white fitted tee, light-wash denim, white sneakers, brown shoulder bag, silver. Ivory.
03 Green 33: green-33 jersey, washed-charcoal wide denim, retro sneakers. Pale sage-grey.
04 Tokyo Uniform: neutral; washed grey oversized sweatshirt, black pinstripe trousers, black loafers, glasses, silver. Silver-grey.
05 Quiet Luxury: female; cream blazer, neutral shirt, wide tailored trousers, leather handbag, loafers. Muted champagne.
06 Midnight Archive: male; black leather jacket, black crewneck, charcoal denim, black boots. Soft graphite-grey.
07 Soft Minimal: female; cream cardigan, white top, beige trousers, ballet flats, shoulder bag. Warm cream.
08 Cobalt: male; textured muted blue knit, cream trousers, silver and white sneakers. Powder blue-grey.
09 Cebu Summer: female or neutral; light linen shirt, relaxed shorts or linen trousers, minimal footwear, small accessories. Coastal sand.
Every look opens and can be edited in the studio. Background tints are very light and interpolate; controls keep their contrast.
New clothes needed: fitted tee, shoulder bag, sweatshirt, pinstripe trousers, blazer, handbag, crewneck, cardigan, ballet flats, blue knit, linen shirt. Tailored, linen and cream trousers may be fabrics of trousers-taupe if they look right.

## Screens
- **Get Started** (`/welcome`; first visit to `/` goes there): small wordmark; runway 58-68% of the height; large FORME behind, partly covered by the mannequins; "01 / 09" and the look's name; selector; "Your style. Your proportions." / "Build your mannequin and try on your wardrobe."; Get Started; "Already have an account? Sign in"; "Explore as guest". Desktop: wide and asymmetrical, no split-screen landing page.
- **Get Started pressed**: neighbours leave along the curve, the front one steps forward, the type fades, the camera settles, the form appears.
- **Sign In**: "Welcome back." / "Your wardrobe is waiting."; email, password, show password, forgot password; same studio with a dressed mannequin. Keyboard open: field and button stay reachable. Success restores body, outfit and rack, then Home; unfinished signup resumes at its step.
- **Forgot, Reset, Verify email**.
- **Signup, exactly six steps, "01 / 06"**, back keeps answers, personal steps can be skipped:
  1 "Let's get acquainted." / "Create a space for your wardrobe." Display name, email, password, terms and privacy, Create Account.
  2 "Choose your mannequin." / "Start with the shape that feels right for you." Three on a small runway in simple base outfits, matte porcelain; rotate, Front, Side, Back; Customize My Mannequin; Use Default.
  3 "Find your silhouette." / "Choose a starting point. You can adjust everything later." Starting shapes from BODY_PLAN as a carousel with one camera and light; the body morphs; no ranking or scores.
  4 "Made to your measurements." / "Adjust your mannequin to look more like you." Height and weight wheels, ruler, cm/ft-in/kg/lb; "Fine-tune my body" with a guide around the region; typed numbers; compare; note that it is an approximation; Save My Measurements; I'll do this later.
  5 "What's your style?" / "Choose the looks you'd actually wear." Streetwear, Japanese Minimalism, Korean Casual, Quiet Luxury, Old Money, Clean Girl, Y2K, Vintage, Soft Feminine, Sporty, Formal, Smart Casual, University, Tropical, Minimalist, Oversized; several; the look appears on their own mannequin; fit Fitted, Regular, Relaxed, Oversized; Create My First Look; Skip for Now.
  6 "Meet your FORME." / "Your first look is ready." 2-3.5 s, can be skipped: light, base outfit, top, bottom, shoes and accessories, three-quarter orbit, front. Enter FORME; Try Another Look; Edit My Mannequin. The mannequin carries over into Home.
- **First Home**: greeting with their name, Today's Look on their mannequin, My Wardrobe, Add Your First Piece, Try Something New, Saved Looks; empty wardrobe: "Make it yours." / "Add a piece from your closet." / "+ Add Clothes".
- **Account**: sign up, verify, sign in and out, forgot, reset, session restore and expiry, guest to account, delete, edit profile. Saved: name, mannequin, body, measurements, styles, fit, appearance, outfit, onboarding step, wardrobe, saved looks.
Errors: "Please check your email address." / "We couldn't sign you in. Check your details and try again." / "Your connection was interrupted. Try again."

## Timing (ms)
Button 100-150, focus 150-220, text 200-350, step 300-500, mannequin choice 400-650, snap 450-700, camera 600-900, reveal 2000-3500. Reduced motion everywhere. No confetti, sparkle, floating decoration or constant spin.

## Tests (rendered pictures; emulation and real devices named apart)
1 Runway: nine looks, loop both ways, neighbour press, framing. 2 Female signup to Home, saved. 3 Male. 4 Neutral, all categories. 5 Sign out and in: signup skipped, body and rack back. 6 Leave at step 4, return to it, no password stored. 7 Guest uploads and saves a look, creates an account, keeps both. 8 360x800, 375x812, 390x844, 393x852, 412x915, 430x932, tablet, desktop: nothing cut, overlapping or hidden, keyboard usable.

## Owners
1 architect: onboarding state, step resume, looks data. 2 creative: reference study, composition, type, tints, `docs/RUNWAY_DESIGN.md`. 3 frontend: screens and routes. 4 3D: bodies, runway, live/picture swap. 5 garments: missing pieces, nine looks, reveal layering. 6 AI: style to first look, Photo Assist. 7 backend: auth flows, saving, migration. 8 motion: drag physics, transitions, reveal. 9 security and performance: review, phone budget. 10 QA: the eight tests.
