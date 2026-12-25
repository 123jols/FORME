# Photorealistic virtual try-on (user brief, verbatim, 25 Dec 2026)

CRITICAL CORE FEATURE UPGRADE — FORME PHOTOREALISTIC VIRTUAL TRY-ON

Continue the existing FORME application.

Preserve all previous requirements, active goal, specialized agents,
interactive wardrobe, shopping imports, personal clothing drawers,
3D mannequin and premium visual direction.

I want to significantly increase the realism and accuracy of
the virtual clothing fitting system.

This is now one of the highest-priority engineering requirements
of the entire project.

============================================================
01. UNDERSTAND THE PRIMARY REQUIREMENT
============================================================

When a user uploads a photograph of their actual clothing,
the mannequin should wear a faithful representation of that
specific garment.

When a user imports a clothing product from Shopee, Lazada,
TikTok Shop or another supported store, preserve the identity
of that actual product.

I do not want the system to detect a black T-shirt and substitute
an unrelated generic black T-shirt.

I want the user to recognize their actual clothing immediately.

Prioritize preservation of:

- Original garment color
- Printed artwork
- Typography
- Logos
- Embroidery
- Graphic placement
- Graphic proportions
- Patterns
- Fabric appearance
- Material texture
- Stitching
- Collar structure
- Sleeve length
- Shoulder width
- Neckline
- Pockets
- Zippers
- Buttons
- Drawstrings
- Distressed details
- Denim fading
- Garment length
- Garment silhouette
- Front and rear design
- Visible construction details

When a garment contains printed text, preserve its exact visible
spelling, orientation, placement and proportions wherever possible.

Avoid generative rewriting of existing artwork.

The uploaded garment must remain the primary visual source.

============================================================
02. RESEARCH REAL VIRTUAL TRY-ON TECHNOLOGY
============================================================

Assign the AI engineer, 3D engineer, garment engineer and
performance engineer to research current virtual try-on
technology before selecting an implementation.

Investigate maintained implementations and official documentation
for relevant technologies, including:

- IDM-VTON
- CatVTON
- OOTDiffusion
- StableVITON
- FASHN virtual try-on
- Google virtual try-on technologies
- Current garment-preserving image generation models
- Garment segmentation models
- Human parsing
- Dense pose estimation
- Garment correspondence
- Texture transfer
- Image-conditioned generation
- Multi-view garment reconstruction
- Single-image garment reconstruction
- Parametric garment fitting
- Neural rendering
- Physically based cloth simulation

Research newer and better alternatives if available.

Evaluate each candidate according to:

- Garment identity preservation
- Text and logo preservation
- Fabric realism
- Compatibility with faceless mannequins
- Body shape preservation
- Support for upper-body clothing
- Support for lower-body clothing
- Support for full outfits
- Multiple clothing layers
- Generation quality
- Processing speed
- GPU memory requirements
- Deployment complexity
- Licensing and commercial-use restrictions
- Availability of free or self-hosted options
- API costs
- Privacy

Read the actual model documentation and licenses.

Do not assume that publicly available model weights automatically
permit commercial deployment.

Test suitable candidates with representative garment images
where resources are available.

Select the best technically feasible solution based on evidence.

Build a provider-independent architecture so models can be
replaced without rebuilding the entire application.

============================================================
03. HYBRID RENDERING ARCHITECTURE
============================================================

Implement three complementary rendering systems.

SYSTEM A — REAL-TIME INTERACTIVE 3D

Use Three.js, React Three Fiber, GLB garment assets, skeletal
deformation, morph targets and physically based materials.

Purpose:

- Real-time mannequin interaction
- Adjustable measurements
- Rotating the mannequin
- Clothing selection
- Interactive wardrobe
- Garment positioning
- Outfit composition
- Lightweight previews

SYSTEM B — PHOTOREALISTIC AI TRY-ON

Use a genuine virtual try-on system capable of conditioning
its result on the actual garment reference.

Purpose:

- High-fidelity garment appearance
- Natural fabric draping
- Realistic folds
- Product-specific visual identity
- Studio-quality fashion photography
- Editorial outfit generation
- Realistic front and supported alternative views

SYSTEM C — GARMENT RECONSTRUCTION

Where supported, reconstruct more detailed wearable assets
using additional garment photographs, measurements and
compatible reconstruction models.

Purpose:

- Improved three-dimensional garment accuracy
- Individualized garment geometry
- Improved consistency across viewing angles
- Better material and texture reproduction

Keep these three systems synchronized through shared garment
and outfit identifiers.

Clearly distinguish interactive previews, generated images
and reconstructed 3D assets.

============================================================
04. GARMENT IMAGE CAPTURE
============================================================

Create a premium garment capture experience called:

Scan My Clothes

Allow users to upload:

- Front photograph
- Back photograph
- Left-side photograph
- Right-side photograph
- Fabric close-up
- Printed artwork close-up
- Collar detail
- Sleeve detail
- Size label
- Product size chart
- Product photographs
- Shopping screenshots

Provide two scanning experiences.

QUICK SCAN

One photograph.

Allow users to generate an approximate preview immediately
when supported.

ADVANCED SCAN

Multiple photographs of the same garment.

Guide users through capturing the garment from multiple
directions.

Include subtle framing guides and photography instructions.

Recommend:

- Even lighting
- Visible garment edges
- Minimal background clutter
- Front-facing garment orientation
- Complete sleeves
- Visible collar
- Visible hem
- Minimal occlusion
- High-resolution photographs

Do not require additional images when a usable initial preview
can already be produced.

Explain which additional photographs would improve accuracy.

============================================================
05. INTELLIGENT GARMENT EXTRACTION
============================================================

Implement an image preprocessing pipeline.

STEP 1 — IMAGE VALIDATION

Check resolution, orientation, blur, exposure and garment
visibility.

STEP 2 — GARMENT DETECTION

Identify individual garments and their boundaries.

STEP 3 — SEGMENTATION

Create accurate garment masks.

Preserve fine details such as:

- Drawstrings
- Thin straps
- Loose sleeves
- Collar openings
- Distressed edges
- Lace
- Small accessories

STEP 4 — BACKGROUND REMOVAL

Remove unnecessary surroundings without removing garment details.

STEP 5 — GARMENT LANDMARKS

Identify supported garment landmarks.

- Collar center
- Shoulder points
- Sleeve ends
- Armpits
- Waistband
- Hem corners
- Pocket locations
- Centerline
- Graphic boundaries

STEP 6 — DETAIL EXTRACTION

Preserve original visual details as separate reusable assets
where possible.

- Graphic textures
- Printed text
- Logos
- Embroidery
- Fabric appearance
- Pattern samples

STEP 7 — COLOR PROCESSING

Preserve the original visible garment colors.

Avoid automatically oversaturating, recoloring or changing
product designs.

Account for lighting variation conservatively.

Allow the user to correct colors manually.

Always retain the original uploaded garment reference.

============================================================
06. EXACT GRAPHIC AND PRINT PRESERVATION
============================================================

This is especially important for streetwear clothing.

If a user uploads a black oversized T-shirt containing a large
white graphic, the resulting mannequin should preserve that
specific white graphic.

Do not generate a different illustration.

Do not change visible words.

Do not invent additional logos.

Do not replace the design with a similar-looking print.

Implement a garment texture preservation system.

Where technically feasible:

- Extract visible artwork from the source image.
- Preserve the source artwork at high resolution.
- Identify its position relative to garment landmarks.
- Correct supported perspective distortion.
- Map the artwork onto compatible garment UV coordinates.
- Preserve the graphic's aspect ratio.
- Deform the artwork consistently with fabric movement.
- Apply lighting without destroying the source details.
- Maintain natural fabric occlusion and folds.

For AI-generated try-on images, investigate mechanisms for
preserving or restoring the original design through reference
conditioning, correspondence mapping and localized compositing.

Do not rely exclusively on a text description of the garment.

Provide manual adjustment tools:

- Move graphic
- Resize graphic
- Rotate graphic
- Adjust placement
- Correct alignment
- Front print placement
- Back print placement
- Reset to original

Allow users to compare the uploaded artwork against the
resulting garment.

============================================================
07. PERSONALIZED MANNEQUIN PRESERVATION
============================================================

The mannequin must remain consistent when clothing changes.

Preserve:

- Height
- Body proportions
- Shoulder width
- Waist shape
- Hip proportions
- Leg length
- Arm length
- Body profile
- Mannequin material
- Pose
- Camera perspective
- Studio environment

The default mannequin should remain faceless, smooth and
matte porcelain white.

Do not generate a human face.

Do not introduce hair.

Do not unintentionally change the mannequin's body shape.

Do not replace the mannequin with a different human model.

Use a consistent rendered base mannequin as the visual input
for compatible virtual try-on models.

Where supported, generate:

- Garment replacement masks
- Pose information
- Depth information
- Body segmentation
- Surface normals
- Clothing region masks
- Occlusion information

Use these signals to improve clothing placement and protect
the parts of the mannequin that should remain unchanged.

Test whether the chosen try-on models support faceless
mannequins before relying on them.

============================================================
08. REALISTIC FABRIC BEHAVIOR
============================================================

Make clothing behave according to its material.

HEAVYWEIGHT COTTON

- Structured shoulders
- Soft but substantial folds
- Natural sleeve volume
- Slightly stiff oversized silhouette

LIGHT COTTON

- Softer drape
- Fine wrinkles
- Natural hanging behavior
- Lightweight movement

DENIM

- Structured leg volume
- Natural creases around knees
- Waistband structure
- Realistic stitching
- Ankle stacking
- Original wash patterns

LEATHER

- Natural grain
- Controlled reflections
- Structured folds
- Realistic highlights
- Material thickness

HOODIES

- Visible fabric thickness
- Structured hood
- Natural shoulder drop
- Ribbed cuffs
- Kangaroo pocket volume
- Realistic drawstrings

BAGGY TROUSERS

- Loose thigh geometry
- Natural fabric accumulation
- Realistic interaction with footwear
- Appropriate waistband position
- Natural leg separation

KNITWEAR

- Visible knit structure
- Soft stretching
- Natural fabric texture
- Appropriate sleeve weight

Avoid plastic-looking textures and artificial glossy surfaces.

Do not make oversized clothing appear painted directly onto
the mannequin's body.

============================================================
09. PERSONAL SIZE AND FIT ACCURACY
============================================================

Combine the mannequin's body measurements with available
actual garment measurements.

Allow users to provide:

- Garment chest width
- Shoulder width
- Sleeve length
- Shirt length
- Waist measurement
- Hip measurement
- Inseam
- Rise
- Leg opening
- Fabric stretch
- Seller size chart

Use confirmed dimensions to improve garment placement.

Support comparisons between:

Small
Medium
Large
Extra Large
Double Extra Large

Represent differences through supported garment geometry
and available product data.

Example:

A shirt with a shorter measured length should end higher on
the mannequin.

A garment with greater chest width should allow a looser
silhouette.

An oversized shirt should naturally extend beyond the
shoulder position.

Do not simply enlarge the entire shirt uniformly.

Distinguish approximate visual fit from verified garment
measurements and physical fit simulation.

Never guarantee that clothing will fit perfectly in real life.

============================================================
10. MULTIPLE CLOTHING LAYERS
============================================================

Support complete realistic outfits.

Example outfit:

- White graphic T-shirt
- Brown leather jacket
- Light-wash baggy denim
- Black belt
- Silver watch
- White sneakers

Implement appropriate clothing layer ordering.

Base layer
Inner garment
Outer garment
Bottom garment
Footwear
Accessories

Preserve the appearance of previously selected clothing when
adding another garment.

When adding a jacket, protect the visible T-shirt underneath.

When changing trousers, preserve the jacket and shoes.

When adding a watch, maintain correct wrist orientation.

When adding glasses, preserve the faceless mannequin.

Handle sleeves, cuffs, open jackets, partially tucked shirts
and footwear overlap.

Use appropriate masks and region-specific processing.

Avoid regenerating unrelated outfit regions unnecessarily.

============================================================
11. PHOTOREALISTIC FIT CHECK MODE
============================================================

Create a signature action called:

Realistic Fit Check

Place this action inside the fitting studio.

When selected, initiate the genuine virtual try-on pipeline.

The user should see meaningful processing stages.

Preparing garment
Matching body proportions
Preserving garment details
Applying clothing
Rendering studio lighting
Finalizing preview

Do not simulate completed generation results.

Display actual job status.

Once completed, reveal a full-screen fashion studio render.

Visual requirements:

- Premium photography quality
- Faceless personalized mannequin
- Realistic fabric folds
- Accurate visible garment artwork
- Soft contact shadows
- Seamless white-to-gray cyclorama
- Natural garment proportions
- Correct layering
- Consistent lighting
- High-resolution output

The final image should resemble a professionally photographed
fashion mannequin.

Provide:

- Original product comparison
- Before and after slider
- Zoom
- Garment detail inspection
- Regenerate
- Save look
- Export image
- Outfit Breakdown
- Return to interactive 3D

Preserve the previous generated result while generating
a replacement.

============================================================
12. MULTI-ANGLE CONSISTENCY
============================================================

Support the following views when sufficient data and model
capabilities are available.

- Front
- Rear
- Left
- Right
- Front three-quarter
- Rear three-quarter
- Full body
- Upper body
- Fabric close-up

Maintain the same garment identity between views.

If back photographs are available, use those references for
rear artwork and garment construction.

Avoid copying front artwork onto the back unless the garment
actually contains it.

Do not invent hidden artwork and present it as verified.

Where a rear or side view is estimated, communicate that
the hidden details are reconstructed approximations.

Keep interactive 360-degree rotation available through the
real 3D mannequin system.

Do not market a collection of unrelated generated images as
a coherent interactive 3D garment.

============================================================
13. GARMENT ACCURACY REVIEW
============================================================

Create a new feature called:

Reference Check

Show two synchronized panels.

LEFT

Original uploaded garment photograph.

RIGHT

The garment applied to the mannequin.

Allow users to inspect:

- Color similarity
- Artwork placement
- Print proportions
- Sleeve length
- Collar shape
- Material appearance
- Garment silhouette
- Pattern alignment

Include controls:

Keep original colors
Preserve print
Adjust garment length
Adjust shoulder fit
Adjust sleeve length
Correct graphic placement
Upload additional reference
Regenerate selected region

Offer feedback tools for incorrect results.

Examples:

"The graphic is wrong."
"The color changed."
"The shirt should be longer."
"The pants should be baggier."
"The jacket should remain open."
"The logo is missing."

Use the provided feedback to adjust the affected garment
without unnecessarily changing the entire outfit.

Avoid displaying fabricated accuracy percentages.

============================================================
14. CONSISTENT GARMENT ACROSS THE APPLICATION
============================================================

Every imported garment should have one persistent identity.

When the user imports their actual shirt, that same clothing
record must be used throughout:

- Personal wardrobe
- Clothing rack
- Drawers
- Shelves
- Shopping bag
- Wishlist
- Interactive mannequin
- Realistic Fit Check
- Outfit comparison
- Outfit Breakdown
- Lookbook
- Virtual photoshoot
- Outfit calendar

Preserve the original garment photo and metadata.

Maintain separate associated assets for:

- Original photograph
- Transparent garment cutout
- Folded representation
- Hanging representation
- Three-dimensional template
- Personalized texture
- Wearable geometry
- AI-generated fitting render
- Multi-view references

Use consistent colors, prints and product identifiers.

Do not lose the original product's identity when switching
between application features.

============================================================
15. FREE-FIRST IMPLEMENTATION STRATEGY
============================================================

I prefer a system that minimizes ongoing API expenses.

Research free and open-source alternatives for:

- Background removal
- Clothing segmentation
- Garment recognition
- OCR
- Garment classification
- Virtual try-on
- Texture extraction
- Image processing
- Pose estimation
- Image similarity

Evaluate actual hardware requirements.

Provide local CPU processing where practical.

Provide optional GPU inference for computationally expensive
AI operations.

Allow provider configuration through environment variables.

If a real AI model requires unavailable GPU hardware or paid
credentials, implement the integration and provide clear
configuration instructions.

Do not hide external costs or hardware requirements.

Keep the interactive 3D wardrobe usable independently from
expensive AI generation.

============================================================
16. REALISM AND VISUAL QUALITY TESTS
============================================================

Create representative test cases for:

01. Plain white oversized T-shirt
02. Black graphic streetwear T-shirt
03. Brown leather jacket
04. Printed hoodie
05. Light-wash baggy denim
06. Black pinstripe trousers
07. Striped polo shirt
08. Patterned button-up shirt
09. Embroidered sweatshirt
10. Multi-layer complete outfit

For every test, inspect the original garment and the output.

Check:

- Is the clothing recognizable?
- Was the original color preserved?
- Is the visible printed text correct?
- Is the artwork positioned correctly?
- Are the sleeves believable?
- Is the garment silhouette appropriate?
- Does the material appear realistic?
- Are there visible mannequin intersections?
- Did the mannequin's body unexpectedly change?
- Are unrelated garments preserved?
- Does the outfit remain consistent across supported views?

Use real rendered output for visual evaluation.

Use OCR, image comparison and garment region metrics where
appropriate.

Require independent visual review from the QA agent.

Correct failures and repeat verification.

============================================================
17. STRICT ACCEPTANCE REQUIREMENTS
============================================================

The feature is incomplete if:

- Uploaded graphic shirts become unrelated plain shirts.
- Original printed artwork is unnecessarily replaced.
- Clothing colors change significantly.
- Garments appear painted onto the mannequin.
- The mannequin changes identity during try-on.
- Clothing floats away from the body.
- Different garments intersect visibly.
- Existing clothing disappears unexpectedly.
- AI results are hardcoded.
- Front and back images contradict supplied references.
- The application claims unsupported reconstruction accuracy.
- The clothing rack displays unrelated garment representations.

Prioritize faithful garment identity and visual realism.

============================================================
18. FINAL CREATIVE AND ENGINEERING DIRECTIVE
============================================================

Imagine I take a photograph of my favorite oversized black
T-shirt.

The shirt contains a large vintage graphic on the back,
a small embroidered logo on the front, washed black fabric
and dropped shoulders.

I upload it into FORME.

FORME isolates my actual shirt.

The original artwork remains recognizable.

The washed fabric appearance is preserved.

The shirt appears inside my digital wardrobe.

I open my drawer.

I select that shirt.

I put it on my personalized faceless mannequin.

The shirt follows my mannequin's proportions.

The shoulders drop naturally.

The fabric drapes realistically.

The sleeves have believable volume.

The graphic follows the natural garment folds.

I rotate the mannequin.

I inspect the front.

I inspect the back using my supplied rear photograph.

I combine the shirt with my actual jeans and sneakers.

I select Realistic Fit Check.

The system generates a premium studio-quality visualization
of my specific outfit.

I recognize my clothes immediately.

This is the experience I want.

Faithfulness to the uploaded clothing is the highest priority.

Preserve the existing premium FORME design.

Coordinate all relevant specialized agents.

Research the strongest available implementation methods.

Build the actual functionality.

Test the results visually.

Refine weak results.

Continue autonomously until every technically feasible
requirement has been implemented and verified.

Do not settle for generic garment substitutions.
