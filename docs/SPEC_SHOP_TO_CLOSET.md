# Shop to Closet (user brief, verbatim, 25 Dec 2026)

MAJOR FEATURE EXPANSION — SHOP TO CLOSET

Continue the existing FORME application development.

Preserve the active goal, all previous requirements, 10-agent
workflow, Pinterest-inspired aesthetic, interactive wardrobe,
customizable mannequin, physical drawers, clothing racks and
personal digital closet.

Implement a complete shopping-to-wardrobe integration.

The purpose of this feature is to allow users to discover
clothing from online shopping platforms, import it into FORME,
try it on their personalized mannequin and organize it inside
their digital wardrobe before purchasing it.

This should become one of FORME's signature features.

==================================================
01. SHOP TO CLOSET
==================================================

Create a new feature called Shop to Closet.

Provide a prominent action called:

Import Product

Make it accessible from:

- Main fitting studio
- My Wardrobe
- Clothing rack
- Individual drawers
- Shelves
- Shoe cabinet
- Accessory drawer
- Wishlist
- Shopping bag

Support the following import methods.

01. Paste Product Link
02. Upload Shopping Screenshot
03. Paste Image from Clipboard
04. Upload Product Photograph
05. Scan Shopping QR Code
06. Share to FORME where supported
07. Manual Product Entry

Research currently available official integrations and permitted
product data access for:

- Shopee Philippines
- Lazada Philippines
- TikTok Shop
- SHEIN
- Zalora
- Uniqlo
- Zara
- H&M
- Nike
- Adidas
- Local Philippine clothing stores
- Independent fashion websites

Build a modular provider architecture so additional shopping
platforms can be supported later.

Prioritize Shopee Philippines.

==================================================
02. PASTE TO WEAR
==================================================

Create a beautifully designed product import interface.

Use a minimal white editorial surface integrated into the
existing fashion studio.

Display a compact import field.

Example interface text:

Found something you like?

Paste a product link to try it on.

[ Paste Shopee, Lazada or product URL ]

[ Import Product ]

Include secondary actions for uploading a screenshot and
selecting an image from the gallery.

When a product link is submitted:

1. Validate the URL.
2. Identify the shopping platform.
3. Resolve supported shortened product links safely.
4. Retrieve permitted product information.
5. Identify the relevant garment.
6. Present available product photographs.
7. Allow the user to select a color or variation.
8. Remove the image background where supported.
9. Analyze the garment.
10. Prepare the corresponding digital clothing representation.
11. Display a mannequin preview.
12. Allow the user to store or wear the garment.

Use official APIs, authorized product feeds, permitted metadata
and supported integrations.

Do not bypass shopping platform authentication, CAPTCHA,
access controls or anti-automation protections.

If a product link cannot provide the required data, preserve
the original link and immediately offer a screenshot upload
or manual product entry.

The import experience must remain useful even when a shopping
platform integration is unavailable.

==================================================
03. SCREENSHOT TO CLOSET
==================================================

Implement a powerful shopping screenshot recognition workflow.

Users should be able to screenshot a product page directly
from their Shopee application and upload it into FORME.

The screenshot may contain:

- Product image
- Store interface
- Seller name
- Price
- Discount information
- Reviews
- Color variations
- Size variations
- Promotional banners
- Shopping application navigation
- Multiple product photographs

Use computer vision and OCR to identify the relevant product
image and visible product information.

Automatically suggest a crop around the clothing.

Allow users to adjust the crop manually.

Remove unnecessary shopping interface elements from the
garment preview.

Preserve visible clothing details including:

- Printed graphics
- Embroidery
- Patterns
- Logos
- Collar shape
- Sleeve length
- Fabric appearance
- Colors
- Pockets
- Buttons
- Zippers

If multiple garments are visible, allow users to select
which garment they want to import.

Support multiple screenshots of the same product.

Examples:

Front photograph
Back photograph
Side photograph
Size chart
Fabric close-up
Color selection
Product description

Combine confirmed information into one editable product record.

Avoid retaining unrelated personal information visible in
shopping screenshots.

==================================================
04. AI GARMENT RECOGNITION
==================================================

Implement structured garment recognition.

Extract or suggest:

- Product name
- Clothing category
- Garment type
- Primary color
- Secondary color
- Pattern
- Fabric estimate
- Sleeve type
- Neckline
- Fit
- Silhouette
- Length
- Visible design details
- Available sizes
- Available colors
- Brand when verified
- Seller name
- Platform
- Product URL
- Price
- Currency
- Product identifier
- Recognition confidence

Allow users to correct every extracted field.

Distinguish verified product information from AI estimates.

Do not invent unavailable product specifications, ratings,
discounts, reviews or prices.

Display a premium editable review screen.

Example:

Washed Oversized Tee

₱399

Color         Vintage Black
Fit           Oversized
Size          Large
Material      Cotton blend
Store         Imported seller
Source        Shopee

[ Try On ]
[ Add to Wardrobe ]
[ Save for Later ]

Use sample values only in clearly labeled development fixtures.

==================================================
05. PRODUCT TO DIGITAL GARMENT PIPELINE
==================================================

Implement a multi-stage clothing representation system.

STAGE 1 — PRODUCT CUTOUT

Isolate the actual garment from the shopping image.

Create a transparent background preview.

Preserve the original product's visible appearance.

STAGE 2 — GARMENT CLASSIFICATION

Identify the corresponding clothing template.

Examples:

Oversized T-shirt
Boxy T-shirt
Hoodie
Bomber jacket
Baggy jeans
Cargo pants
Polo shirt
Sneakers

STAGE 3 — THREE-DIMENSIONAL TEMPLATE MATCHING

Select the closest compatible wearable garment mesh.

Adjust supported attributes including:

- Garment dimensions
- Sleeve length
- Shoulder position
- Torso length
- Leg width
- Waist position
- Fit
- Silhouette

STAGE 4 — TEXTURE PERSONALIZATION

Transfer supported colors, patterns and visible printed designs
onto compatible garment texture regions.

Provide manual controls for:

- Graphic placement
- Graphic scale
- Graphic rotation
- Front print
- Back print
- Material color
- Fabric appearance

STAGE 5 — PERSONAL MANNEQUIN FITTING

Apply the compatible garment to the user's personalized mannequin.

Preserve their selected body measurements.

Maintain garment layering.

Correct obvious intersections.

STAGE 6 — OPTIONAL AI VIRTUAL TRY-ON

Where a compatible real AI provider is available, generate a
high-quality editorial try-on image using the product reference
and mannequin representation.

Clearly distinguish:

- Original product photograph
- Approximate interactive 3D preview
- AI-generated fitting visualization
- Verified wearable 3D garment

Do not claim that one product image guarantees an exact
three-dimensional replica or accurate physical fit.

==================================================
06. STORE DIRECTLY INSIDE MY WARDROBE
==================================================

After successfully importing a product, allow the user to
choose its storage location.

Present a miniature interactive preview of their existing
virtual wardrobe.

Available destinations:

Hang on Clothing Rack
Fold into Drawer
Place on Shelf
Store in Shoe Cabinet
Place in Accessory Tray
Save to Wishlist
Add to Shopping Bag
Wear Immediately

Allow users to select an existing drawer.

Example:

Drawer 01 — Everyday Shirts
Drawer 02 — Oversized Shirts
Drawer 03 — School Outfits
Drawer 04 — Pants
Drawer 05 — Gym Clothes

Allow creating a new drawer during import.

Automatically suggest appropriate storage locations based on
the garment category.

Examples:

T-Shirt         Drawer or clothing rack
Jacket          Clothing rack
Hoodie          Clothing rack or shelf
Jeans           Pants drawer
Sneakers        Shoe cabinet
Watch           Accessory tray
Bag             Bag shelf

Remember the user's preferred storage location for future
imports.

==================================================
07. CINEMATIC IMPORT ANIMATION
==================================================

Make importing clothing visually satisfying.

When the product reference is confirmed:

1. Fade away the surrounding shopping screenshot.
2. Reveal the isolated garment.
3. Display its clean product presentation.
4. Transition into its supported 3D representation.
5. Rotate the garment slightly.
6. Reveal the selected wardrobe destination.
7. Animate the garment into storage.

For a clothing rack:

The garment moves toward an available hanger.
The hanger rotates gently.
Neighboring garments move apart.
The new garment settles into position.
The clothing responds with natural secondary movement.

For a drawer:

The drawer slides open.
The garment transitions into its folded representation.
The garment settles onto the existing stack.
The drawer closes naturally.

For a shoe cabinet:

The cabinet opens.
The shoes rotate into their stored position.
Soft contact shadows update.

For immediate try-on:

The camera returns to the mannequin.
The garment transitions into its wearable mesh.
The selected outfit updates.
The previous garment returns to its original position.

Use realistic acceleration, physically believable movement
and controlled cinematic transitions.

Avoid exaggerated effects, unnecessary particles and sparkles.

==================================================
08. OWNED VS WANT TO BUY
==================================================

Clearly separate clothing ownership from virtual storage.

Implement the following product statuses:

Owned
Want to Buy
Considering
Ordered
Delivered
Returned
Unavailable
Archived

Imported shopping products should default to Want to Buy
unless the user confirms ownership.

Allow unpurchased items to appear inside virtual drawers and
racks with a subtle shopping bag indicator.

Provide wardrobe filters:

All Items
Owned
Wishlist
Ordered
Recently Imported
Favorites

Prevent unpurchased clothes from appearing in recommendations
that explicitly request owned clothing only.

When the user marks an item as purchased or delivered, allow
them to move it into their owned wardrobe while preserving
its clothing representation, outfit history and storage data.

==================================================
09. VIRTUAL SHOPPING BAG
==================================================

Create a unified shopping bag across supported online stores.

Allow users to collect potential purchases from multiple
shopping platforms.

Example outfit:

Brown Leather Jacket      Shopee       ₱899
White Oversized Tee       Lazada       ₱299
Baggy Denim               Shopee       ₱699
White Sneakers            TikTok Shop  ₱799

Total                                  ₱2,696

Use actual confirmed prices for real products.

Include:

- Product preview
- Selected variation
- Size
- Shop
- Original product link
- Price
- Price verification date
- Ownership status
- Outfit compatibility
- Remove
- Save for later
- Try on mannequin

Calculate:

- Total outfit cost
- Cost of owned items
- Remaining estimated purchase cost
- Budget remaining
- Known shipping costs where available

Avoid presenting unavailable shipping costs as verified totals.

Provide an Open Original Shop action.

Do not automatically purchase products.

==================================================
10. TRY BEFORE BUYING
==================================================

Create a dedicated experience called Try Before Buying.

Allow users to combine potential purchases with clothes
they already own.

Example:

The user owns:

White sneakers
Black cargo pants
Silver watch
Blue jeans

The user imports:

Brown oversized shirt from Shopee

FORME automatically generates several possible outfits using
the imported shirt and existing owned clothing.

Provide:

01. Best Match
02. Casual
03. Streetwear
04. Minimal
05. Experimental

Display these outfits using the existing Look Rotation
mannequin carousel.

Allow users to compare:

Current wardrobe
Potential purchase
Alternative product
Different product color
Different supported fit

Make it easy to answer:

"Will this shirt look good with my existing clothes?"

==================================================
11. SIZE ASSISTANT
==================================================

Allow users to upload the seller's actual size chart.

Use OCR to extract available clothing dimensions.

Examples:

Chest width
Shoulder width
Garment length
Sleeve length
Waist
Hip
Inseam
Leg opening

Support centimeters and inches.

Distinguish flat garment width from full circumference.

Compare compatible seller measurements against the user's
saved body measurements and preferred fit.

Allow users to specify:

Slim fit
Regular fit
Relaxed fit
Oversized fit
Extra oversized fit

Display suggested sizes with understandable explanations.

Example:

Medium
Closer fit through the chest.

Large
Relaxed fit with additional length.

XL
More oversized silhouette.

Visualize approximate garment length where supported.

If the size chart is missing or unclear, request additional
measurements or display insufficient information.

Do not guarantee sizing accuracy.

Never fabricate a seller's size chart.

==================================================
12. PRODUCT COLOR VARIATIONS
==================================================

If a seller provides multiple color variations, allow users
to preview them directly on the mannequin.

Present actual supported color options as minimal swatches.

Examples:

Washed Black
Vintage Brown
Cream
Ash Gray
Olive
Navy Blue

Update the garment material and available product reference
when switching variants.

Preserve distinct printed graphics for different variants.

Allow side-by-side variant comparison.

Display simulated recolors separately from actual available
seller variations.

==================================================
13. SMART PURCHASE INTELLIGENCE
==================================================

Implement useful shopping assistance.

WARDROBE COMPATIBILITY

Calculate how many distinct valid outfits can be created
with a potential purchase using owned garments.

Example:

This shirt works with:

- 4 existing trousers
- 3 existing shoes
- 2 available jackets

Show the actual compatible outfit combinations.

DUPLICATE DETECTION

Compare the imported product against existing clothing.

Example:

"You already own two similar black oversized shirts."

Show the matching garments.

COST PER WEAR

Allow the user to estimate cost per wear based on a manually
selected expected usage frequency.

BUDGET MODE

Support personal shopping budgets.

₱500
₱1,000
₱1,500
₱2,500
₱5,000
Custom

PRICE WATCH

Support price monitoring only through authorized data sources.

Display when the price was last verified.

Allow manual price updates and optional reminders when live
price tracking is unsupported.

SMART ALTERNATIVES

Where supported, suggest visually similar products within
the user's budget.

Never invent live listings.

==================================================
14. SHARE DIRECTLY TO FORME
==================================================

Implement supported PWA sharing capabilities.

Where platform and browser support allow, enable users to:

1. Open a shopping application.
2. Select a clothing product.
3. Tap Share.
4. Choose FORME.
5. Receive the product link inside the application.
6. Continue the import workflow.

Implement an appropriate Web Share Target integration for
supported installed PWA environments.

Provide clipboard paste, screenshot upload and manual entry
alternatives on unsupported platforms.

Do not require users to install another application to use
the essential import workflow.

==================================================
15. BULK SHOPPING IMPORT
==================================================

Allow users to upload multiple shopping screenshots.

Detect individual products.

Create separate product records.

Allow users to:

- Review detected garments
- Correct garment information
- Assign categories
- Choose clothing variations
- Select storage locations
- Import multiple products together

Implement background job processing with real status updates.

Supported states:

Queued
Reading screenshot
Identifying garment
Preparing cutout
Matching clothing template
Preparing preview
Ready
Failed
Cancelled

Provide retry and cancellation functionality.

Do not display fake processing percentages.

==================================================
16. DATABASE EXPANSION
==================================================

Extend the existing database with:

ShoppingPlatforms
ProductImports
ImportedProducts
ProductVariants
ProductImages
ProductSources
ProductSizeCharts
ProductMeasurements
ProductPriceHistory
ProductOwnership
ShoppingBags
ShoppingBagItems
Wishlists
WishlistItems
PurchaseRecords
ProductGarmentMappings
ProductCompatibility
ImportJobs

Maintain relationships between:

Original product
Imported garment
Personal wardrobe item
Three-dimensional garment
Storage location
Selected outfit
Purchase status

Preserve the original product link even when the user
moves the item between drawers or racks.

Handle removed products gracefully.

Ensure data ownership and private image storage.

==================================================
17. DESIGN REQUIREMENTS
==================================================

Maintain the established FORME visual identity.

Primary UI reference:

https://ph.pinterest.com/pin/997899229959367133/

3D clothing reference:

https://ph.pinterest.com/pin/900790362959929289/

Design principles:

- Seamless white photography background
- Soft realistic shadows
- Matte white furniture
- Brushed chrome details
- Minimal editorial typography
- Thin monochromatic icons
- Generous negative space
- Premium physical interactions
- Smooth camera movements

The shopping integration should feel like an extension of
the fashion studio.

Avoid copying the visual appearance of Shopee or Lazada.

Avoid orange shopping dashboards, excessive promotional
banners, flashy discounts, crowded product cards and
unnecessary badges.

Keep the FORME experience sophisticated and consistent.

==================================================
18. MANDATORY ACCEPTANCE TESTS
==================================================

TEST 1 — SHOPPING LINK

Paste a supported product URL.
Validate the source.
Retrieve available permitted product metadata.
Handle unavailable metadata with a screenshot fallback.
Confirm the garment.
Save the original link.

TEST 2 — SCREENSHOT IMPORT

Upload a shopping screenshot.
Identify the product.
Extract available clothing information.
Review the cutout.
Confirm the selected garment.

TEST 3 — DIGITAL DRAWER

Import a shirt.
Choose an existing drawer.
Store the shirt.
Close the drawer.
Refresh the application.
Reopen the drawer.
Verify the garment remains available.

TEST 4 — CLOTHING RACK

Import a jacket.
Place it on a hanger.
Browse the rack.
Select the jacket.
Apply it to the mannequin.

TEST 5 — MIXED OUTFIT

Combine an imported shirt with owned jeans and sneakers.
Verify the resulting outfit.
Calculate the remaining purchase cost.

TEST 6 — OWNERSHIP

Save an imported product as Want to Buy.
Verify it is excluded from owned-only recommendations.
Change its status to Owned.
Verify its availability in the personal wardrobe.

TEST 7 — SIZE CHART

Upload a seller size chart.
Verify extracted measurements.
Check unit conversions.
Display supported fit recommendations.

TEST 8 — MOBILE

Verify clipboard paste, screenshot upload, drawer interaction,
mannequin preview and original shop navigation on mobile.

TEST 9 — ERROR RECOVERY

Test invalid URLs, deleted products, unavailable integrations,
missing credentials, unsupported images and failed processing.

Run functional tests, visual inspections, lint, type checking
and production builds.

Correct discovered problems.

==================================================
19. FINAL CREATIVE VISION
==================================================

Imagine I am scrolling through Shopee and discover a beautiful
oversized brown T-shirt.

I copy the link.

I open FORME.

I paste the link.

The product appears inside my minimalist white fashion studio.

FORME identifies the shirt and prepares a digital garment.

I inspect the shirt.

I rotate it.

I choose the available color.

I hang it on my chrome clothing rack.

I open my drawer and select my actual baggy jeans.

I open my shoe cabinet and select my existing sneakers.

I dress my personalized mannequin.

I compare three different outfits.

I decide whether buying the shirt makes sense.

I save the outfit and return to the original shopping platform
when I am ready to purchase.

Once the shirt arrives, I mark it as owned.

It becomes part of my permanent personal wardrobe.

This is the experience I want.

Integrate it into the full FORME application.

Continue coordinating the existing ten specialized agents.

Preserve all previous requirements.

Prioritize functional implementation, visual quality, realistic
clothing, reliable shopping imports and seamless interactions.

Do not stop at mockups or hardcoded demonstrations.

Continue autonomously until all feasible requirements are
implemented, tested and visually refined.
