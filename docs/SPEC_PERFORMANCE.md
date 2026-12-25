# Mobile performance engine (user brief, verbatim, 25 Dec 2026)

CRITICAL SYSTEM REQUIREMENT — FORME MOBILE PERFORMANCE ENGINE

Continue the existing FORME development project.

Preserve every previous feature, realistic virtual try-on
requirement, personal wardrobe, shopping import, interactive
drawers, 3D garments, mannequin customization, animation system
and premium Pinterest-inspired visual direction.

Mobile smoothness is now a mandatory engineering priority.

I want FORME to feel exceptionally smooth when used on iPhones,
Android phones, tablets, laptops and desktop computers.

The application must remain responsive while users are:

- Uploading clothing photographs
- Importing shopping screenshots
- Processing AI virtual try-on requests
- Rotating the mannequin
- Adjusting height and weight
- Changing clothing
- Opening wardrobe drawers
- Browsing clothing racks
- Dragging garments onto the mannequin
- Comparing outfits
- Generating fashion posters
- Switching between application screens

Do not sacrifice usability for unnecessary graphical effects.

Preserve the premium visual quality through intelligent
optimization and adaptive rendering.

============================================================
01. RESEARCH AND PERFORMANCE ARCHITECTURE
============================================================

Use the full available capabilities of Claude Opus 5.6.

Assign the performance engineer, 3D engineer, frontend engineer,
motion designer, AI engineer and QA engineer to coordinate
mobile optimization.

Research current official documentation covering:

- iOS Safari performance optimization
- WebKit memory management
- Android Chrome performance optimization
- Mobile WebGL optimization
- Three.js mobile rendering
- React Three Fiber performance
- Adaptive rendering resolution
- GPU texture compression
- Mobile GPU limitations
- Efficient React state management
- Progressive web applications
- Web Workers
- Browser hardware acceleration
- Mobile image processing
- Battery-efficient rendering
- Thermal throttling
- Core Web Vitals

Inspect the existing implementation before optimizing.

Measure actual performance bottlenecks.

Avoid speculative rewrites without profiling evidence.

============================================================
02. PERFORMANCE TARGETS
============================================================

Target the following engineering budgets.

HIGH-END DEVICES

- Stable 60 FPS during primary interactions
- Higher refresh rates when supported and sustainable
- High-quality garment textures
- High-quality lighting and shadows
- Full cinematic transitions

MIDRANGE DEVICES

- Target 60 FPS
- Adaptive rendering resolution
- Optimized garment materials
- Reduced secondary animation complexity
- Efficient lighting and contact shadows

LOW-END DEVICES

- Target stable 30 FPS or better
- Reduced geometry complexity
- Optimized textures
- Simplified lighting
- Lightweight garment previews
- Reduced post-processing

USER EXPERIENCE TARGETS

- Largest Contentful Paint under 2.5 seconds at the 75th percentile
- Interaction to Next Paint under 200ms at the 75th percentile
- Cumulative Layout Shift below 0.1 at the 75th percentile
- Immediate visual feedback for user actions
- Avoid long main-thread tasks exceeding 50ms
- Avoid visible freezing during clothing changes
- Avoid unnecessary network requests
- Avoid continuous rendering while idle

Use these as measurable performance targets.

Report actual achieved measurements.

Never fabricate performance results.

============================================================
03. AUTOMATIC ADAPTIVE GRAPHICS ENGINE
============================================================

Build a centralized adaptive graphics system.

Create four quality modes.

AUTO
PERFORMANCE
BALANCED
ULTRA

AUTO should be the default.

Determine suitable settings using actual measured runtime
performance and supported browser capabilities.

Monitor:

- Frame time
- Dropped frames
- Rendering workload
- Active textures
- Geometry count
- Draw calls
- Interaction responsiveness
- Canvas resolution
- Sustained performance degradation
- Memory indicators where available

Do not depend exclusively on device names, browser types or
user-agent detection.

Automatically adjust:

- Device pixel ratio
- Render resolution
- Texture resolution
- Shadow resolution
- Lighting complexity
- Geometry level of detail
- Antialiasing
- Post-processing
- Reflection quality
- Garment simulation complexity
- Number of simultaneously rendered garments

Implement stable quality transitions.

Avoid constantly switching between quality modes.

Use sustained performance measurements, separate upgrade and
downgrade thresholds and cooldown periods.

Reduce unnecessary graphical complexity before reducing
important garment details.

Preserve:

- Original clothing graphics
- Shirt artwork
- Visible logos
- Clothing colors
- Mannequin proportions
- Primary garment silhouette
- Interface readability

============================================================
04. OPTIMIZE THE 3D MANNEQUIN
============================================================

Implement multiple levels of detail for the mannequin.

HIGH DETAIL

Used for close-up inspections, photography mode and supported
high-performance devices.

MEDIUM DETAIL

Used for ordinary full-body interactions.

LOW DETAIL

Used for secondary mannequins, distant previews and constrained
devices.

Maintain consistent anatomy and silhouette between levels.

Optimize:

- Mesh topology
- Vertex count
- Skeleton complexity
- Bone influences
- Morph target evaluation
- Unnecessary geometry
- Material count
- Draw calls

Avoid recalculating body measurements every frame.

When users adjust height or weight, update only affected
geometry and dependent garments.

Keep measurement interactions immediately responsive.

Use lightweight previews during dragging.

Apply expensive final calculations after the interaction settles.

============================================================
05. OPTIMIZE THE CLOTHING SYSTEM
============================================================

Do not load the entire clothing catalog into GPU memory.

Load only:

- Currently worn garments
- Currently inspected garment
- Nearby wardrobe items
- A small number of likely next selections

Implement lazy loading, request cancellation and priority queues.

Create optimized garment asset variants.

Use appropriate techniques such as:

- GLB optimization
- Meshopt or Draco compression where beneficial
- KTX2 and Basis Universal textures
- Texture atlases
- Geometry reuse
- Material sharing
- Frustum culling
- Instanced geometry for repeated objects
- Level-of-detail systems

Keep high-resolution original garment sources available for
inspection and exports.

Avoid keeping unnecessary full-resolution textures resident.

Preserve uploaded print details and artwork.

Use higher-resolution texture regions for important graphics
when needed.

Compile and prepare likely garment materials before switching
where supported.

Prevent visible shader compilation freezes.

Reuse garment meshes and materials where possible.

============================================================
06. MOBILE-FRIENDLY CLOTHING PHYSICS
============================================================

Avoid running computationally expensive full cloth simulation
continuously on mobile devices.

Use a hybrid approach.

- Precomputed garment folds
- Garment morph targets
- Skeletal deformation
- Lightweight spring physics
- Baked animations
- Simplified collision geometry
- Precomputed clothing fit variants
- Selective secondary motion

Apply dynamic movement only where it improves realism.

Examples:

Hoodie strings
Jacket hems
Loose sleeves
Hanging clothing
Hanger movement
Drawer contents

Limit physics updates to active interactions.

Stop simulations once the clothing has settled.

Use stable simulation time steps.

Avoid excessive physics calculations while the user is simply
viewing the mannequin.

============================================================
07. INTERACTION-FIRST RENDERING
============================================================

Implement intelligent rendering behavior.

DURING MANNEQUIN ROTATION

Temporarily reduce expensive effects.

Maintain responsive camera motion.

Restore detailed rendering after rotation settles.

DURING CLOTHING SWIPING

Render the active garment and nearby alternatives.

Use optimized assets for distant clothing.

Avoid loading every wardrobe item simultaneously.

DURING DRAWER ANIMATION

Animate the drawer as an organized group.

Avoid expensive independent simulation for every folded shirt.

DURING CAMERA TRANSITIONS

Use controlled rendering quality.

Avoid rebuilding the entire scene.

DURING IDLE

Stop unnecessary rendering.

Use on-demand rendering and invalidate the scene when
something actually changes.

Pause nonessential animation loops when the page is hidden.

Resume safely when users return.

============================================================
08. AI PROCESSING WITHOUT PHONE LAG
============================================================

This is an extremely important requirement.

Users should be able to upload clothing photographs without
the entire application freezing.

Separate AI processing from the interactive rendering system.

Do not execute expensive AI inference directly on the browser's
main UI thread.

Use an appropriate combination of:

- Server-side GPU inference
- Background job queues
- Web Workers
- WebAssembly where beneficial
- Asynchronous image processing
- Non-blocking uploads
- Progressive image previews

Heavy virtual try-on inference should use a suitable backend
when mobile hardware cannot process it efficiently.

Implement the following workflow.

1. User selects a clothing photograph.
2. Immediately display a lightweight local preview.
3. Validate the image.
4. Process a properly sized working copy asynchronously.
5. Preserve the original source securely.
6. Upload the required image.
7. Submit the AI processing job.
8. Allow the user to continue browsing the wardrobe.
9. Display genuine job progress.
10. Prepare the result in the background.
11. Reveal the completed garment smoothly.

Allow users to cancel processing.

Prevent outdated results from overwriting newer clothing
selections.

Deduplicate repeated processing requests.

Cache suitable results using per-user permissions.

Do not force users to remain on a blocking loading screen
while AI processing runs.

============================================================
09. LARGE PHOTO UPLOAD OPTIMIZATION
============================================================

Support photographs from modern iPhone and Android cameras.

Handle supported formats including:

- JPEG
- PNG
- WebP
- HEIC and HEIF through compatible conversion
- AVIF where supported

Implement appropriate fallbacks for unsupported formats.

Validate file size, decoded dimensions and image integrity.

Correct image orientation.

Generate optimized working copies for:

- Wardrobe thumbnails
- Folded garment previews
- Clothing rack previews
- Interactive mannequin textures
- AI processing
- High-quality inspection
- Final exports

Avoid decoding multiple full-resolution camera photographs
simultaneously.

Process large uploads through bounded queues.

Release temporary image buffers and object URLs.

Avoid unnecessary Base64 conversions.

Use efficient binary upload mechanisms.

Preserve original artwork quality and product identity.

Never permanently reduce the original reference image merely
to improve preview performance.

============================================================
10. REALISTIC FIT CHECK OPTIMIZATION
============================================================

Maintain two distinct performance pipelines.

INTERACTIVE MODE

Optimized real-time 3D mannequin.
Instant clothing selection.
Fast rotation and measurement changes.
Responsive wardrobe interactions.

REALISTIC FIT CHECK MODE

High-fidelity AI-generated fitting visualization.
Advanced fabric folds.
Garment artwork preservation.
Photorealistic studio lighting.
High-resolution output.

Generate photorealistic results asynchronously.

Do not regenerate the photorealistic image on every small
measurement adjustment or camera movement.

Allow users to finish their adjustments and request the
final detailed render.

Provide reusable previews while the new image is processing.

Show the previous result until the replacement is ready.

Ensure the interactive mannequin remains usable throughout
the process.

============================================================
11. REACT AND FRONTEND PERFORMANCE
============================================================

Audit all components for unnecessary rerenders.

Separate high-frequency 3D updates from ordinary UI state.

Avoid React state updates on every animation frame.

Use refs and renderer-level updates for appropriate
high-frequency transforms.

Use selective state subscriptions.

Memoize expensive calculations when profiling justifies it.

Avoid recreating geometries, materials and textures on every
component render.

Use code splitting.

Lazy-load:

- AI tools
- Advanced wardrobe editors
- Social features
- Poster generation
- Virtual photoshoot
- Advanced garment configuration
- Secondary environments

Virtualize large clothing lists.

Keep navigation responsive during background processing.

Use transform and opacity animations for appropriate DOM
transitions.

Avoid repeated layout measurement and forced synchronous
reflow during gestures.

============================================================
12. IOS SAFARI OPTIMIZATION
============================================================

Pay special attention to Apple mobile devices.

Test the application on iOS Safari and installed PWA mode
where available.

Account for:

- Limited graphics memory
- High device pixel ratios
- WebGL context loss
- Browser background suspension
- Dynamic address bar height
- Safe-area insets
- Portrait and landscape changes
- Touch gesture conflicts
- Large camera photographs
- Browser tab restoration
- Memory-related page reloads

Use responsive viewport units with appropriate fallbacks.

Handle WebGL context loss and restoration.

Preserve the user's current outfit configuration when recovering.

Avoid unnecessary large render targets.

Avoid excessive simultaneous WebGL contexts.

Prefer a persistent shared 3D renderer when practical.

Dispose of unused rendering resources correctly.

Implement reliable image format conversion fallbacks.

Test returning to the application after switching to:

- Camera
- Photos
- Shopee
- TikTok
- Another browser tab
- Home screen

Recover gracefully from interrupted uploads and background
processing.

============================================================
13. ANDROID PERFORMANCE OPTIMIZATION
============================================================

Support a wide range of Android hardware.

Test:

- Budget Android phones
- Midrange Android phones
- Flagship Android phones
- Chrome
- Samsung Internet where available
- Installed PWA mode

Adapt to different GPUs, supported texture formats, memory
conditions and display refresh rates.

Avoid assuming all Android devices provide the same graphics
performance.

Optimize for devices with constrained memory.

Avoid multi-second freezes when:

- Selecting photographs
- Decoding textures
- Loading 3D garments
- Opening drawers
- Switching outfits
- Running background processes

Provide adaptive lighting, shader and texture configurations.

Maintain core functionality through graceful fallback modes.

============================================================
14. TOUCH INTERACTION ENGINE
============================================================

Create responsive, natural touch interactions.

Support:

- One-finger mannequin rotation
- Pinch to zoom
- Double tap to reset
- Clothing rack swiping
- Drag to wear
- Drawer opening
- Horizontal outfit browsing
- Vertical measurement controls
- Bottom sheet gestures

Use a unified pointer interaction system.

Resolve gesture conflicts explicitly.

Avoid accidental page scrolling during mannequin rotation.

Allow normal browser scrolling outside interactive regions.

Use appropriate touch-action configuration.

Use passive event listeners where compatible.

Keep gestures synchronized with the rendering loop.

Handle pointer cancellation and interrupted gestures.

Momentum should feel natural and controlled.

Do not allow overlapping animations to create unresponsive
interactions.

Every ongoing animation should be interruptible when practical.

============================================================
15. MEMORY MANAGEMENT
============================================================

Implement a centralized asset lifecycle manager.

Manage:

- Textures
- Materials
- Geometries
- Render targets
- Image bitmaps
- Temporary canvases
- Blob URLs
- Event listeners
- Animation loops
- Workers
- Network requests

Use bounded caches with eviction policies.

Implement reference counting or equivalent ownership tracking
for shared rendering assets.

Dispose of unused resources safely.

Prevent memory leaks when switching between garments.

Prevent memory growth when repeatedly opening drawers.

Prevent memory growth after uploading multiple photographs.

Track active renderer resource counts in development builds.

Test extended usage of at least 30 minutes where feasible.

Verify that repeated clothing changes do not cause continuous
unbounded memory growth.

============================================================
16. BATTERY AND THERMAL OPTIMIZATION
============================================================

Prevent unnecessary battery consumption.

Avoid rendering a static mannequin continuously.

Pause hidden scenes.

Stop garment physics after motion settles.

Avoid unnecessary polling.

Apply backoff to background job updates.

Reduce sustained graphical workload when frame performance
degrades.

Provide a battery-saving graphics mode.

Avoid relying on unsupported direct temperature monitoring.

Infer sustained performance problems through measured frame
times and available runtime signals.

Maintain stable responsiveness during longer wardrobe sessions.

============================================================
17. PROGRESSIVE LOADING EXPERIENCE
============================================================

The first screen should become usable quickly.

Load in this priority order:

1. Essential interface and typography.
2. Lightweight mannequin preview.
3. Default outfit.
4. Interactive camera controls.
5. Primary wardrobe functionality.
6. Nearby garment assets.
7. High-resolution textures.
8. Secondary studio environments.
9. Advanced tools.

Avoid waiting for the entire wardrobe to download before
displaying the fitting studio.

Use a premium loading experience.

For example, display a softly lit mannequin silhouette that
transitions smoothly into the fully rendered outfit.

Avoid fake loading percentages.

Keep critical controls responsive.

Provide meaningful retry states when assets fail to load.

============================================================
18. NETWORK AND OFFLINE OPTIMIZATION
============================================================

Optimize for unstable mobile internet and limited data.

Implement:

- Appropriate HTTP caching
- Versioned static assets
- Progressive uploads
- Upload retry support
- Request cancellation
- Request deduplication
- IndexedDB where suitable
- Selective service worker caching
- Offline outfit drafts
- Local wardrobe metadata caching

Allow users to access cached clothing and saved outfits
when offline where possible.

Queue recoverable operations.

Explain when AI services or shopping integrations require
an active internet connection.

Do not expose private wardrobe images through public caches.

============================================================
19. HIGH-RESOLUTION EXPORT WITHOUT FREEZING
============================================================

Support high-quality fashion poster generation without
blocking the main interface.

Target:

1080 × 1080
1080 × 1350
1080 × 1920
2160 × 3840

Use separate rendering targets, tiled rendering or backend
export jobs where necessary.

Avoid allocating oversized canvases that exceed mobile
device limits.

Use workers for supported image composition workloads.

Provide a lower-memory export option where required.

Respect the user's selected export quality.

Never silently replace requested high-resolution exports
with low-resolution results.

============================================================
20. PERFORMANCE SETTINGS
============================================================

Create a minimal settings section called:

Graphics & Performance

Include:

Graphics Quality

- Automatic
- Performance
- Balanced
- Ultra

Motion

- Full Motion
- Reduced Motion
- Minimal Motion

Texture Quality

- Automatic
- Standard
- High

Battery Saver

- On
- Off

Data Saver

- On
- Off

Respect the operating system's reduced-motion preference.

Keep Automatic mode optimized so ordinary users do not need
to configure anything manually.

============================================================
21. MANDATORY PERFORMANCE STRESS TESTS
============================================================

Perform the following tests where hardware is available.

TEST 01

Rotate the mannequin continuously for 60 seconds.

TEST 02

Rapidly switch between 30 garments.

TEST 03

Open and close wardrobe drawers 30 times.

TEST 04

Browse 100 personal wardrobe items.

TEST 05

Upload 10 large clothing photographs through a bounded queue.

TEST 06

Start AI garment processing while rotating the mannequin
and browsing the wardrobe.

TEST 07

Adjust height, weight, shoulders and waist repeatedly.

TEST 08

Switch between multiple saved outfits.

TEST 09

Generate high-resolution outfit posters.

TEST 10

Switch between portrait and landscape orientation.

TEST 11

Background and restore the application repeatedly.

TEST 12

Simulate slow mobile internet and interrupted uploads.

TEST 13

Simulate WebGL context loss and recovery.

TEST 14

Test the application under CPU and GPU constraints.

TEST 15

Run extended continuous usage to identify memory leaks,
battery-intensive behavior and sustained frame degradation.

For each test, capture appropriate measurements.

Include:

- Average FPS
- Median frame time
- 95th percentile frame time
- Dropped frames
- Long tasks
- Interaction latency
- Loading duration
- Draw calls
- Active texture counts
- Memory usage where supported
- Console errors
- Recovery behavior

============================================================
22. REAL DEVICE VERIFICATION
============================================================

Use physical devices whenever available.

Test representative devices across these categories:

- Older supported iPhone
- Modern iPhone
- High-refresh-rate iPhone
- Budget Android
- Midrange Android
- Flagship Android

Use Safari Web Inspector for iOS profiling.

Use Chrome DevTools remote debugging for Android profiling.

Use browser automation and mobile emulation for additional
coverage.

Clearly distinguish physical device testing from emulation.

A mobile viewport screenshot is not sufficient evidence of
actual mobile GPU performance.

Never claim a device was tested when it was unavailable.

Create PERFORMANCE_REPORT.md.

Include:

- Device and browser
- Test environment
- Graphics mode
- Measured performance
- Identified bottlenecks
- Implemented improvements
- Before and after measurements
- Remaining limitations
- Untested devices

============================================================
23. FINAL ACCEPTANCE REQUIREMENTS
============================================================

The application should meet these expectations:

- Mannequin rotation remains responsive.
- Clothing changes avoid noticeable freezing.
- Drawers open naturally.
- Clothing racks respond immediately.
- Photo uploads do not block ordinary interactions.
- AI processing runs asynchronously.
- Memory usage remains controlled.
- Clothing artwork remains recognizable.
- Navigation remains responsive.
- High-resolution exports recover gracefully from limits.
- The application handles background suspension.
- Mobile controls work correctly on iOS and Android.
- Graphics adjust automatically to measured performance.

If a performance target is missed:

1. Profile the affected workflow.
2. Identify its bottleneck.
3. Implement the appropriate correction.
4. Repeat the measurement.
5. Document the result.

Never solve performance problems by silently removing
required functionality.

Preserve the premium 2028 aesthetic.

============================================================
24. FINAL DEVELOPMENT DIRECTIVE
============================================================

I want the smoothness of a professionally engineered native
mobile application.

When I swipe through clothing, it should follow my finger.

When I open a drawer, it should respond immediately.

When I rotate the mannequin, the movement should remain
fluid and controlled.

When I upload a real photograph of my shirt, the application
should remain usable while processing it.

When the realistic garment is ready, it should appear through
a refined transition.

I want both beautiful visuals and excellent performance.

Do not assume expensive graphics automatically create
a premium experience.

Use intelligent rendering, optimized assets, asynchronous
processing and careful engineering.

Preserve every existing feature.

Continue coordinating all specialized agents.

Implement performance improvements throughout development.

Run verification and correct bottlenecks.

Continue autonomously until all feasible requirements are
implemented and properly tested.

Make FORME feel fast, responsive, realistic and effortless
on both iOS and Android.
