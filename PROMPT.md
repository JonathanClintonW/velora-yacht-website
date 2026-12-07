# MASTER PROMPT — IMMERSIVE 3D LUXURY YACHT WEBSITE

## 1. Role and Objective

Act as a senior creative developer, 3D graphics engineer, UI/UX designer, naval visualization specialist, and full-stack software architect.

Build a complete, production-ready luxury yacht showcase website that combines cinematic web experiences, interactive 3D environments, realistic yacht architecture, and first-person interior exploration.

The website should feel like a combination of a luxury automotive configurator, an interactive architectural experience, and a modern exploration video game.

Use **VELORA — Beyond the Horizon** as the working brand identity.

The experience must be visually exceptional, responsive, accessible, highly optimized, and functional across desktop, tablet, and mobile devices.

Do not build a generic landing page with a decorative 3D model. Build a complete interactive digital yacht showroom.

## 2. Technology Stack

Use the following technologies:

- Next.js with App Router
- React
- TypeScript with strict mode
- Three.js
- React Three Fiber
- React Three Drei
- React Three Rapier for collision detection where necessary
- Zustand for global state management
- GSAP and ScrollTrigger for cinematic animations
- Lenis for smooth scrolling
- Tailwind CSS
- React Postprocessing for selective visual effects
- Lucide React for icons
- Web Workers for expensive background calculations where appropriate

Use mutually compatible, stable package versions.

Avoid unnecessary dependencies, paid APIs, mandatory external services, and proprietary rendering platforms.

Design the architecture to support free-tier static hosting where possible.

## 3. Creative Direction

Create a sophisticated, editorial, ultra-premium maritime aesthetic.

Visual direction:

- Deep ocean navy
- Warm ivory
- Champagne gold
- Natural teak wood
- Brushed metallic finishes
- Desaturated turquoise
- Cinematic lighting
- Elegant serif display typography
- Minimalist sans-serif body typography
- Generous negative space
- Refined architectural layouts
- Large-scale photography-inspired compositions

Avoid generic SaaS layouts, excessive glassmorphism, neon gradients, excessive rounded cards, unnecessary animations, and cluttered interfaces.

Every interaction should feel intentional, elegant, and refined.

The website should resemble a high-end digital experience designed for an internationally recognized luxury yacht manufacturer.

## 4. Yacht Collection

Create six distinct fictional yacht models, each with unique geometry, proportions, interior layouts, materials, and specifications.

### VELORA S18 — Sport Yacht

- 18-meter yacht
- Aerodynamic exterior
- Open cockpit
- Two guest cabins
- Compact galley
- Luxury sunbathing area
- Swim platform

### VELORA C24 — Cruiser Yacht

- 24-meter yacht
- Three guest cabins
- Spacious main salon
- Flybridge
- Outdoor dining area
- Integrated entertainment space

### VELORA M32 — Motor Yacht

- 32-meter yacht
- Multiple decks
- Four guest cabins
- Owner's suite
- Panoramic salon
- Jacuzzi and outdoor lounge

### VELORA E42 — Explorer Yacht

- 42-meter expedition yacht
- Rugged architectural design
- Observation lounge
- Expedition equipment storage
- Tender garage
- Multiple guest suites

### VELORA G60 — Superyacht

- 60-meter superyacht
- Multiple luxury decks
- Grand staircase
- Private cinema
- Infinity pool
- Wellness area
- Owner's private deck
- Beach club

### VELORA X85 — Megayacht

- 85-meter flagship yacht
- Distinctive sculptural exterior
- Helipad
- Large swimming pool
- Multiple entertainment areas
- Grand atrium
- Presidential suite
- Private gym and spa
- Underwater observation lounge

All specifications are fictional concept specifications. Clearly distinguish them from verified real-world engineering data.

Each yacht must be genuinely different. Do not simply resize or recolor the same 3D model.

## 5. Procedural 3D Yacht Generation

Prioritize procedurally generated 3D geometry using Three.js and TypeScript.

Build a reusable yacht-generation system capable of producing:

- Curved hull geometry
- Bow and stern structures
- Multiple deck levels
- Superstructures
- Glass windows
- Railings
- Staircases
- Interior walls
- Doors and corridors
- Furniture
- Lighting fixtures
- Swimming pools
- Sun decks
- Navigation equipment
- Tender boats
- Mechanical exterior details

Use custom BufferGeometry, parametric curves, extrusion, lathe geometry, instancing, and reusable architectural components.

Avoid constructing every yacht from visibly basic rectangular shapes.

Ensure that hulls have smooth, convincing nautical proportions and that deck transitions, interior spaces, entrances, staircases, and exterior openings are spatially consistent.

Create a data-driven yacht configuration system so additional yachts can be added without rewriting the entire application.

Do not rely on mandatory external 3D assets. Optional optimized GLB assets may be supported through a separate asset-loading pipeline.

## 6. Cinematic Homepage

Create an immersive homepage featuring a yacht floating in a realistic ocean environment.

Include:

- Cinematic camera introduction
- Slowly moving ocean waves
- Natural yacht buoyancy motion
- Dynamic water reflections
- Realistic environmental lighting
- Subtle atmospheric effects
- Interactive camera movement
- Elegant typography overlays
- Scroll-driven yacht storytelling

As users scroll, transition between cinematic scenes:

1. Yacht emerging from the horizon
2. Full exterior reveal
3. Close-up of hull craftsmanship
4. Exterior deck presentation
5. Transition toward the interior
6. Luxury material showcase
7. Yacht collection introduction
8. Invitation to explore the virtual showroom

Use coordinated camera paths, text transitions, parallax effects, and section animations.

Maintain a stable and readable HTML interface independently of the 3D canvas.

Do not hijack native scrolling or make essential content dependent on animation completion.

## 7. Interactive Yacht Showroom

Create a dedicated 3D showroom where visitors can browse the complete yacht collection.

Features:

- 360-degree yacht rotation
- Orbit camera controls
- Zoom and pan
- Exterior inspection
- Yacht switching
- Fullscreen mode
- Camera reset
- Automatic rotation toggle
- Technical hotspots
- Model specifications
- Dimension overlays
- Exterior and interior mode switching
- Screenshot functionality where supported

Provide predefined cinematic camera angles:

- Bow view
- Stern view
- Port side
- Starboard side
- Aerial view
- Waterline view
- Flybridge view
- Beach club view

Switch between views using smooth camera transitions.

## 8. First-Person Interior Walkthrough

Implement a fully interactive first-person walkthrough system that allows visitors to enter and explore yachts as if they were inside a video game.

### Desktop Controls

- WASD movement
- Mouse-controlled camera
- Arrow key alternatives
- Shift to move faster
- E to interact
- Escape to exit pointer lock

### Mobile Controls

- Virtual movement joystick
- Swipe-based camera controls
- Touch interaction buttons
- Tap-to-navigate mode
- Adjustable control sensitivity

### Walkthrough Functionality

- Collision detection
- Consistent camera height
- Staircase navigation
- Deck-to-deck movement
- Door opening and closing
- Interactive room entry
- Room identification
- Automatic spawn points
- Teleportation between rooms
- Contextual interaction prompts
- Smooth camera movement
- Walkthrough progress tracking

Allow visitors to explore salons, bedrooms, bathrooms, kitchens, dining areas, bridges, entertainment rooms, outdoor decks, beach clubs, and other yacht-specific spaces.

Ensure interiors match their corresponding exterior architecture.

Prevent players from walking through walls, furniture, floors, closed doors, and deck boundaries.

Provide an accessible guided-tour alternative for users who do not want to use first-person controls.

## 9. Interactive Deck Plans

Create architectural deck plans for every yacht.

Include:

- Top-down floor plans
- Deck selector
- Room labels
- Interactive room hotspots
- Current visitor location
- Walking direction indicator
- Zoom and pan
- Room descriptions
- Direct room teleportation
- Expandable minimap
- Printable deck plans

Generate deck plans from the same underlying spatial data used to construct the 3D interiors.

Maintain synchronization between the floor plan and the walkthrough environment.

Visitors must be able to access deck plans directly without downloading or initializing the 3D experience.

## 10. Yacht Customization Studio

Build a real-time yacht configurator.

Allow visitors to customize:

### Exterior

- Hull color
- Hull finish
- Superstructure color
- Window tint
- Deck material
- Railing finish
- Exterior upholstery
- Yacht name displayed on the stern

### Interior

- Flooring
- Wood finishes
- Wall materials
- Furniture colors
- Marble finishes
- Upholstery
- Ambient lighting
- Decorative materials

Provide curated design collections:

- Mediterranean Elegance
- Modern Scandinavian
- Classic Maritime
- Contemporary Minimalism
- Midnight Luxury
- Coastal Serenity

Apply material changes in real time without regenerating unnecessary geometry.

Support configuration reset, undo, redo, local saving, shareable configuration URLs, and exportable configuration summaries.

## 11. Dynamic Ocean and Environment System

Create selectable environmental experiences:

- Sunrise
- Midday
- Golden hour
- Sunset
- Blue hour
- Night
- Overcast
- Foggy morning

Create selectable fictional maritime environments:

- Mediterranean coastline
- Monaco-inspired marina
- Tropical island
- Open ocean
- Norwegian-inspired fjord
- Private luxury harbor

Include adjustable settings for wave intensity, wind, cloud coverage, environmental lighting, and water appearance.

Use efficient shader-based water rendering.

Support realistic yacht buoyancy and subtle rocking motion without introducing excessive physics calculations.

Provide a stable-deck mode during interior walkthroughs to reduce motion sickness.

## 12. Interactive Onboard Systems

Make the yacht feel alive through contextual interactions.

Allow visitors to:

- Open and close doors
- Switch interior lights
- Adjust ambient lighting
- Open and close curtains
- Toggle entertainment displays
- Activate pool lighting
- Extend or retract selected exterior features
- Inspect navigation consoles
- Change furniture configurations where supported
- Activate night illumination
- Explore tender storage areas

Include interaction animations and optional contextual sound effects.

Audio must be muted by default and enabled only by the visitor.

Clearly identify simulated interactions that do not represent actual marine control systems.

## 13. Guided Cinematic Tour

Create an automated yacht tour for visitors who prefer a passive experience.

Include:

- Curated camera paths
- Smooth room-to-room transitions
- Automatic deck changes
- Architectural annotations
- Feature highlights
- Tour chapters
- Play and pause controls
- Skip and previous controls
- Tour progress indicators
- Optional captions

Allow users to interrupt the guided tour and enter manual exploration at any point.

Provide both short highlight tours and complete yacht tours.

## 14. Virtual Sailing Experience

Add an optional demonstration mode that simulates cruising aboard a yacht.

Features:

- Bridge camera
- Captain's viewpoint
- Passenger deck viewpoint
- Third-person chase camera
- Adjustable simulated cruising speed
- Heading indicator
- Ocean wake effects
- Environmental changes
- Cinematic sailing sequences

Keep the sailing simulation lightweight and separate from the main showroom.

This is an entertainment experience, not a professional navigation simulator.

## 15. Yacht Comparison System

Allow visitors to compare up to three yachts side by side.

Compare:

- Length
- Beam
- Guest capacity
- Crew capacity
- Number of cabins
- Number of decks
- Concept cruising speed
- Concept maximum speed
- Interior amenities
- Outdoor amenities
- Entertainment facilities
- Indicative fictional pricing

Include visual scale comparisons and deck-plan previews.

Do not initialize multiple high-resolution WebGL scenes simultaneously. Use static previews by default and load interactive views only when requested.

## 16. Photography Mode

Create a dedicated photography mode for capturing cinematic yacht compositions.

Include:

- Free camera movement
- Field-of-view adjustment
- Exposure adjustment
- Time-of-day controls
- Depth-of-field toggle
- Composition grid
- Interface hiding
- Screenshot export
- Predefined cinematic camera presets

Render high-resolution screenshots on demand rather than maintaining a permanently high-resolution framebuffer.

## 17. Website Pages

Build complete, interconnected pages:

- Homepage
- Yacht Collection
- Individual Yacht Details
- 3D Showroom
- Virtual Walkthrough
- Yacht Configurator
- Deck Plans
- Yacht Comparison
- Brand Story
- Design and Craftsmanship
- Ownership Experience
- Charter Experience
- Contact and Inquiry
- Privacy Policy

Every page must have its own coherent layout, responsive behavior, loading states, metadata, and navigation.

The website must remain useful even when visitors never activate the 3D experience.

## 18. Commercial Features

Include realistic luxury yacht sales and charter functionality:

- Yacht inquiry forms
- Request a brochure
- Request a private viewing
- Schedule a demonstration
- Charter inquiry
- Saved yacht favorites
- Saved yacht configurations
- Personalized yacht recommendations based on selected preferences
- Downloadable yacht specification summaries
- Shareable yacht details

Create a lightweight, functional demonstration workflow without pretending to submit real inquiries when no backend is configured.

Clearly document how a production email service, database, or CRM can be integrated.

## 19. Performance Optimization — Critical Requirement

Performance is a first-class architectural requirement.

Optimize every page, component, animation, 3D scene, texture, material, and interaction.

### Next.js Optimization

- Use Server Components wherever practical.
- Limit Client Components to interactive requirements.
- Dynamically import heavy 3D components.
- Apply route-based code splitting.
- Lazy-load nonessential features.
- Optimize fonts with next/font.
- Optimize images and responsive image sizes.
- Prevent unnecessary hydration.
- Avoid unnecessary client-side JavaScript.
- Prefer static generation for informational pages.
- Avoid loading the entire yacht collection into memory.

### Three.js Optimization

- Use adaptive device pixel ratios.
- Implement multiple levels of detail.
- Use instanced meshes for repeated geometry.
- Merge compatible static geometries.
- Reuse geometries, textures, and materials.
- Minimize draw calls.
- Apply frustum culling.
- Implement room-based visibility management.
- Load only relevant yacht decks and rooms.
- Use efficient collision meshes.
- Avoid expensive real-time reflections on lower-end devices.
- Limit dynamic shadow-casting lights.
- Use baked or approximated ambient lighting where practical.
- Dispose of unused GPU resources.
- Prevent memory leaks during yacht switching.
- Pause rendering when the canvas is outside the viewport.
- Pause unnecessary updates when the browser tab is inactive.
- Use on-demand rendering for scenes without continuous animation.
- Avoid unnecessary React state updates inside render loops.

### Asset Optimization

- Prefer procedural geometry and reusable materials.
- Use compressed textures where appropriate.
- Support KTX2 and Basis Universal textures.
- Support Draco or Meshopt compression for optional GLB assets.
- Use appropriately sized textures for each quality tier.
- Avoid oversized HDR environments.
- Cache reusable assets.
- Prevent duplicate asset requests.
- Load nonessential assets progressively.

### Interior Optimization

- Render only rooms and decks relevant to the visitor.
- Use simplified collision geometry.
- Disable invisible lighting and interactions.
- Avoid rendering complete hidden interiors during exterior exploration.
- Preload nearby rooms when appropriate.
- Avoid complex real-time global illumination.

### Adaptive Graphics Settings

Automatically select an initial quality preset based on observed device performance and available capabilities.

Provide manual quality options:

- Low
- Medium
- High
- Ultra
- Automatic

Adjust:

- Render resolution
- Shadow resolution
- Reflection quality
- Water complexity
- Texture resolution
- Geometry detail
- Postprocessing
- Particle density
- Draw distance

Use sustained frame-time measurements with hysteresis to prevent constant quality switching.

### Performance Targets

Treat the following as measurable targets, not guaranteed results:

- Desktop: approximately 60 FPS on capable hardware
- Mobile: approximately 30–60 FPS depending on hardware
- LCP: 2.5 seconds or less at the 75th percentile
- INP: 200 milliseconds or less at the 75th percentile
- CLS: 0.1 or less at the 75th percentile
- Lighthouse performance score: aim for 90+ on optimized non-3D pages
- Minimal initial JavaScript payload
- Fast navigation between standard pages

Do not sacrifice functionality or accessibility merely to achieve benchmark scores.

Measure actual performance and document the test conditions.

## 20. Progressive Enhancement and Fallback Experience

The website must not become unusable when WebGL is unavailable, disabled, unsupported, or too demanding for a device.

Provide lightweight alternatives:

- Static yacht previews
- Image-based galleries
- Interactive 2D deck plans
- Room descriptions
- Yacht specifications
- Comparison tools
- Material swatch previews
- Inquiry forms

Allow visitors to choose between:

- Full 3D Experience
- Lightweight Experience

Do not initialize the 3D engine on lightweight pages unless requested.

Handle WebGL context loss gracefully and provide recovery options.

Visitors must be able to browse yachts and compare layouts without entering the walkthrough.

## 21. Responsive Design and Accessibility

Support:

- Large desktop monitors
- Standard laptops
- Tablets
- Mobile phones
- Touchscreen devices
- Portrait and landscape orientations

Implement semantic HTML, keyboard navigation, visible focus indicators, accessible form labels, sufficient color contrast, descriptive screen-reader labels, and accessible dialogs.

Respect prefers-reduced-motion.

Provide alternatives to mouse-only, touch-only, pointer-lock, and animation-dependent interactions.

Aim for WCAG 2.2 AA compliance for the conventional website interface.

Prevent horizontal overflow, overlapping controls, inaccessible navigation, and unintended layout shifts.

## 22. Search Engine Optimization

Implement:

- Page-specific metadata
- Open Graph metadata
- Social sharing previews
- Canonical URLs
- XML sitemap
- Robots.txt
- Semantic page structure
- Appropriate structured data
- Search-friendly yacht descriptions
- Descriptive image alternative text

Ensure that yacht specifications, room descriptions, and important commercial content exist as readable HTML.

Do not hide essential content exclusively inside WebGL canvases.

## 23. Software Architecture

Use a modular, maintainable, data-driven architecture.

Separate:

- Website interface
- 3D rendering engine
- Procedural geometry generation
- Yacht configuration data
- Interior generation
- Environment system
- Camera controllers
- Walkthrough controls
- Collision system
- Material library
- Interaction system
- Performance management
- Application state

Suggested directory structure:

- src/app/
- src/components/ui/
- src/components/layout/
- src/components/sections/
- src/components/three/
- src/engine/core/
- src/engine/yachts/
- src/engine/geometry/
- src/engine/interiors/
- src/engine/materials/
- src/engine/environment/
- src/engine/controls/
- src/engine/physics/
- src/engine/optimization/
- src/data/yachts/
- src/data/deck-plans/
- src/hooks/
- src/stores/
- src/types/
- src/utils/
- public/assets/
- tests/

Use shared spatial schemas for yacht geometry, deck plans, room boundaries, collision meshes, doors, and navigation points.

Avoid monolithic components, duplicated logic, unnecessary abstractions, hardcoded scene coordinates scattered throughout components, and tightly coupled systems.

## 24. Testing and Quality Assurance

Implement appropriate automated tests using Vitest and Playwright.

Test:

- Page navigation
- Yacht switching
- Interior walkthrough controls
- Collision boundaries
- Staircase navigation
- Deck-plan synchronization
- Material customization
- Saved configurations
- Shareable URLs
- Mobile interactions
- Graphics quality switching
- WebGL fallback
- WebGL context recovery
- Accessibility
- Responsive layouts
- Inquiry form validation

Inspect GPU memory usage, frame times, asset loading, draw calls, and repeated yacht switching.

Ensure that repeated navigation does not cause uncontrolled memory growth.

Resolve TypeScript errors, broken imports, hydration errors, browser warnings, and production build failures.

Do not claim functionality has been tested unless it has actually been tested.

## 25. Deployment and Documentation

Make the project open-source friendly and suitable for static deployment where possible.

Avoid mandatory paid infrastructure, metered third-party APIs, and runtime services that could introduce unexpected costs.

Provide:

- Complete README
- Installation instructions
- Development instructions
- Production build instructions
- Deployment instructions
- Architecture documentation
- Yacht-generation documentation
- Instructions for adding new yachts
- Graphics settings documentation
- Performance optimization documentation
- Fallback experience documentation
- Known limitations
- Asset attribution and licensing
- Environment variable examples if required

Document any features that require a backend separately.

## 26. Implementation Strategy

Develop the project in functional stages:

1. Establish the website architecture and design system.
2. Build the reusable procedural yacht-generation engine.
3. Complete one flagship yacht with a coherent exterior and explorable interior.
4. Implement first-person navigation, collisions, and deck plans.
5. Build ocean environments and cinematic camera systems.
6. Implement customization and interactive onboard systems.
7. Expand the engine to support the remaining five yachts.
8. Complete all website pages and commercial functionality.
9. Implement progressive enhancement and performance optimization.
10. Test, benchmark, refine, and document the complete project.

Prioritize working functionality before expanding visual complexity.

## 27. Final Acceptance Criteria

The finished website must:

- Showcase six visually distinct, explorable yachts.
- Include coherent exterior and interior architecture.
- Support first-person interior walkthroughs.
- Provide interactive, synchronized deck plans.
- Support real-time exterior and interior customization.
- Include cinematic storytelling and parallax animations.
- Provide dynamic ocean and lighting environments.
- Support interactive onboard features.
- Include yacht comparison and commercial inquiry functionality.
- Work across desktop and mobile devices.
- Provide an accessible non-3D alternative.
- Manage CPU, GPU, and memory resources responsibly.
- Build successfully for production.
- Include comprehensive documentation.

Do not deliver placeholder buttons, unfinished pages, fake interactions, duplicated yacht models, or disconnected interior environments.

Do not stop after creating the homepage or a basic 3D prototype.

Build the actual application and implement the described functionality. Where a feature cannot be completed, document its exact limitation rather than presenting it as functional.

The final result should feel like a complete, immersive luxury yacht universe rather than a conventional yacht catalog.