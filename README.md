# VELORA — Beyond the Horizon

An immersive 3D showroom for **VELORA**, a fictional luxury yacht brand. Six yachts, from an 18 m sport yacht to an 85 m megayacht, are generated from data in the browser, then dressed in photographic materials, scanned furniture, photographed skies and real coastlines. Visitors can orbit them, walk through every deck in first person, configure materials, read interactive deck plans, sail them, photograph them and send an inquiry. The site still works when WebGL is not available.

> **VELORA is fictional.** Yachts, specifications, prices and charter rates are concept data for demonstration only. They are not verified engineering or commercial information. The onboard systems (lights, screens, consoles, sailing) are simulations.

## Contents

- [Features](#features)
- [Quick start](#quick-start)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Configuration](#configuration)
- [Deployment](#deployment)
- [Testing](#testing)
- [Documentation](#documentation)
- [Known limitations](#known-limitations)
- [Licence and attribution](#licence-and-attribution)

## Features

| Area | What it does |
| --- | --- |
| **Homepage** | An 8-scene scroll story driven by GSAP ScrollTrigger and Lenis, with a live 3D G60 whose camera follows the scroll. It falls back to a pre-rendered still on light devices. |
| **Six generated yachts** | S18 Sport, C24 Cruiser, M32 Motor, E42 Explorer, G60 Superyacht and X85 Megayacht. Each has its own parametric hull, superstructure, deck layout, interior, equipment and character: swept windscreens on the cruiser and motor yachts, reverse-raked bridge glass on the explorer, a crowned hardtop and wrap-around screen on the sport yacht, hull windows shaped per design. Superstructures are dressed in continuous coated-glass bands under sculpted deck-edge fascias, with chained stainless or glass railings, lofted radar arches, radomes on pedestals, anchors in recessed pockets and horn cleats. |
| **Rendering** | Physically based materials: clearcoat paint, coated glazing (near-black body, about 15 % reflectance) and photographic albedo / normal / roughness scans (oak, walnut, linen, leather, marble) at true scale, with procedural fallbacks on the Low tier. Interior furniture mixes fitted procedural joinery with scanned glTF models (Meshopt-compressed, instanced) and soft contact shadows; saloons and cabins have coffered ceilings with concealed LED coves. Interiors are lit by a saloon-shaped light probe and downlight-style fill; AgX tone mapping with a light photographic grade. Ultra (and the photo studio) adds ambient occlusion, and Ultra adds planar sea reflections. |
| **3D showroom** | Orbit, pan and zoom. 8 camera presets (bow, stern, port, starboard, aerial, waterline, flybridge, beach club), technical hotspots, a dimension overlay, an interior cut-away for each deck, fullscreen and high-resolution screenshots. |
| **Walkthrough** | First-person exploration with WASD and the mouse (pointer lock), or a touch joystick, swipe-look and tap-to-navigate on phones. It has collisions, stairs, opening doors, room detection, teleporting, exploration progress and short or complete guided tours with captions. |
| **Deck plans** | Architectural SVG plans built from the same spatial model as the 3D scene. They support zoom and pan (wheel, drag, pinch, keyboard), list rooms, mark the visitor's location and direction, offer teleport links and print cleanly. No WebGL needed. |
| **Configurator** | 15 material slots and 6 design collections. Includes undo/redo, a custom transom name, designs saved locally, share URLs, and HTML and JSON export. |
| **Environments** | 8 times of day from photographed HDR skies, each lighting the scene with its own sun, and 6 locations — five with real terrain (elevation data and Sentinel-2 satellite imagery) for the Amalfi Coast, Monaco, Bora Bora, Geirangerfjord and Portofino. Terrain is lit with per-pixel normals from the elevation data, erosion relief and (High/Ultra) sun shadows ray-marched through the height field. The ocean is a two-system Gerstner sea (swell plus wind sea, up to 12 components) shaded per pixel with footprint filtering, Fresnel reflection, sun glitter, forward scattering, shallow-water tint from the imagery, whitecaps, hull-contact foam and a Kelvin wake, matched by CPU buoyancy. A hull mask keeps the sea out of every cabin, garage and cut-away. Below-waterline windows look into a lit water volume. Atmospheric haze with height falloff ties sea, land and sky together. A stable-deck option reduces motion. |
| **Onboard interactions** | Doors, room lights, curtains, screens, pool and underwater lights, exterior features (transom platform, garage, hull balconies), simulated consoles, furniture configurations and night illumination. Optional sound is muted by default. |
| **Virtual sailing** | Bridge, captain, passenger and chase cameras, with throttle, heading, a Kelvin wake, a cinematic autopilot and a simulated navigation console. |
| **Photo studio** | Field of view, exposure, depth of field, composition grids, 8 presets, free-fly camera and captures up to 4× resolution in PNG, JPEG or WebP. |
| **Comparison** | Up to 3 yachts with specifications, scale silhouettes and deck plan previews. The 3D view loads only when asked for. |
| **Commerce** | Forms for inquiries, brochures, private viewings, demonstrations and charters, with accessible validation. Also favourites, saved designs, a yacht finder with recommendations, downloadable specification sheets and sharing. Without a backend everything runs in an honest **demonstration mode**. |
| **Pages** | Home, Collection, Yacht details, Showroom, Walkthrough, Configurator, Deck Plans, Compare, Finder, Saved, Brand Story, Craftsmanship, Ownership, Charter, Contact, Privacy and Credits. Editorial pages are illustrated with real-time renders of the same 3D models. |
| **Performance** | Low, Medium, High and Ultra tiers, plus Auto (device assessment and adaptive frame-time hysteresis). Includes LOD, merged geometry, instancing, Meshopt-compressed models, WebP textures, Web Worker procedural textures and pathfinding, lazy interiors and lazily streamed furniture, paused rendering off-screen, disposal on unmount and WebGL context-loss recovery. |
| **Accessibility & SEO** | Aims for WCAG 2.2 AA (checked with automated axe tests), keyboard access everywhere, reduced-motion support and a lightweight mode. Also metadata, Open Graph images, canonical URLs, sitemap, robots and JSON-LD. |

## Quick start

Requirements: **Node.js 20.9 or newer** and npm. You do not need a GPU for development, but the 3D views run best with hardware WebGL 2.

```bash
npm install
npm run dev          # http://localhost:3000
```

Production build and local preview:

```bash
npm run build        # static export to out/
npm start            # serves out/ on http://localhost:3000 (PORT=xxxx to change)
```

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload (Turbopack). |
| `npm run build` | Production static export to `out/`. Also runs `scripts/flatten-segments.mjs`, so in-app navigation works on any static host (see [Deployment](#deployment)). |
| `npm start` | Zero-dependency static server for `out/` (`scripts/serve-static.mjs`). |
| `npm run typecheck` | `tsc --noEmit` (strict, `noUncheckedIndexedAccess`). |
| `npm run lint` | ESLint (Next.js core-web-vitals, TypeScript, React hooks). |
| `npm test` | Vitest unit tests: geometry, hull water exclusion, layouts, collision, navigation, deck plans, configurator, quality, forms, recommendations, environment, walkthrough. |
| `npm run test:e2e` | Playwright end-to-end tests against the built site (run `npm run build` first). |
| `npm run verify` | Typecheck, lint, unit tests and build in one go. |
| `npm run capture:gallery` | Renders four exterior and two interior stills per yacht (photo studio and walkthrough) used across the site (needs a built site, then rebuild). Set `CHROME_PATH` to use an installed Chrome instead of Playwright's Chromium (also for the measurement scripts). |
| `node scripts/build-assets.mjs` | Rebuilds the downloaded assets — skies, terrain, textures, models (`--only=…`). Development only; the results are committed, so normal builds never need the network. |
| `npm run measure:performance` | Measures load time, frame times, draw calls and GPU resources for every yacht and tier (needs a built site). See [docs/GRAPHICS-AND-PERFORMANCE.md](docs/GRAPHICS-AND-PERFORMANCE.md). |

## Project structure

```
src/
  app/                    Next.js App Router
    page.tsx              Homepage (scroll story)
    (site)/               Content pages with header, footer and smooth scroll
    (experience)/         Full-viewport 3D apps: showroom, walkthrough,
                          configurator, sailing, photography
  components/
    three/                Canvas wrapper, environment, yacht model, post-processing, scenes
    experience/           HTML interfaces of the 3D apps (HUDs, panels, touch controls)
    plans/                SVG deck plans and elevations (no WebGL)
    sections/, layout/, forms/, ui/, home/, seo/
  engine/                 Framework-agnostic 3D and simulation code
    geometry/             Parametric hull model, hull mesh, geometry kit (merged buckets)
    interiors/            Spatial compiler: walls, doors, stairs, windows, furnishing, validation
    yachts/               Scene builder: architecture, furniture, glTF furniture models, equipment, hotspots
    materials/            Palette, collections, photographic + procedural textures, material library, interior probe
    environment/          HDR sky, Gerstner waves, ocean shader, real terrain, presets
    physics/              2.5D collision, navigation grid + A* (Web Worker)
    controls/             Input, walkthrough controller, tours, camera presets
    optimization/         Quality tiers, frame monitor, device assessment
    core/                 Geometry math, screenshots
    audio/                Synthesised, opt-in sound effects
  data/                   Yacht definitions, deck plans, site content, gallery and asset manifests
  stores/                 Zustand stores (settings, configurator, favourites, environment…)
  hooks/, utils/, types/
tests/
  unit/                   Vitest
  e2e/                    Playwright
scripts/                  Static server, segment flattening, gallery capture, asset pipeline (scripts/assets)
public/assets/            Skies, terrain, textures, models and gallery renders (all generated by the scripts above)
docs/                     Architecture and guides
```

## Configuration

Copy `.env.example` to `.env.local` and adjust as needed:

| Variable | Default | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `https://velora.example.com` | Canonical URL for metadata, Open Graph, sitemap and JSON-LD. |
| `NEXT_PUBLIC_BASE_PATH` | *(empty)* | Serve from a sub-path, such as `/velora` on GitHub Pages. |
| `NEXT_PUBLIC_INQUIRY_ENDPOINT` | *(unset)* | HTTPS endpoint that receives inquiries as JSON. When unset, forms run in demonstration mode. |
| `NEXT_OUTPUT` | `export` | Set to `standalone` to build a Node server instead of a static export. |

## Deployment

The default build is a fully **static site** in `out/`. Any static host works, including free tiers: Netlify, Cloudflare Pages, Vercel (static), GitHub Pages, S3 + CloudFront or nginx.

1. Set `NEXT_PUBLIC_SITE_URL` (and `NEXT_PUBLIC_BASE_PATH` for a sub-path).
2. Run `npm run build`.
3. Upload the contents of `out/`.

Requirements and notes for hosts:

- URLs use trailing slashes (`/yachts/g60/`), and each page is a `index.html` file in its folder. Most hosts serve these without any configuration.
- `404.html` is the branded not-found page.
- Next.js writes client-navigation payloads as nested folders, but the router requests them with dot-joined names. `npm run build` runs `scripts/flatten-segments.mjs`, which adds the dot-joined copies. If you run `next build` on its own, run that script afterwards too, or in-app navigation will request missing files.
- Long-term caching is safe for `/_next/static/*` (the files are content-hashed). Serve the other files with revalidation.

For a Node deployment (for example to add API routes for a CRM), set `NEXT_OUTPUT=standalone` and follow the [Next.js self-hosting guide](https://nextjs.org/docs/app/guides/self-hosting).

## Testing

```bash
npm test                      # unit tests (Vitest)
npx playwright install chromium   # first time only
npm run build && npm run test:e2e # end-to-end (Playwright)
```

The end-to-end suite starts the static server itself. It covers:

- every page (status, title, no runtime errors, no horizontal overflow on desktop and phone)
- client-side navigation, canonical URLs, sitemap and robots
- automated WCAG checks with axe
- showroom yacht switching with GPU memory checks
- camera presets, the cut-away and runtime quality switching
- walkthrough keyboard movement, teleporting and guided tours
- the mobile joystick, the mobile menu and touch deck plans
- the configurator: share URLs, undo/redo, invalid codes and saved designs
- form validation and demonstration-mode submission
- favourites, comparison and the finder
- the WebGL fallback, the lightweight mode and WebGL context loss and recovery

See [docs/TESTING.md](docs/TESTING.md).

## Documentation

| Document | Contents |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, rendering lifecycle, state, routing. |
| [docs/YACHT-GENERATION.md](docs/YACHT-GENERATION.md) | Parametric hulls, the spatial compiler, furnishing, validation and how 3D, collision, navigation and plans share one model. |
| [docs/ADDING-YACHTS.md](docs/ADDING-YACHTS.md) | Step-by-step guide to adding a seventh yacht. |
| [docs/GRAPHICS-AND-PERFORMANCE.md](docs/GRAPHICS-AND-PERFORMANCE.md) | Quality tiers, adaptive quality, optimisation techniques, measurements and test conditions. |
| [docs/ACCESSIBILITY-AND-FALLBACK.md](docs/ACCESSIBILITY-AND-FALLBACK.md) | Lightweight mode, WebGL fallback, context loss, reduced motion and WCAG notes. |
| [docs/BACKEND-INTEGRATION.md](docs/BACKEND-INTEGRATION.md) | Connecting inquiries to a CRM or form service, and the payload format. |
| [docs/TESTING.md](docs/TESTING.md) | Unit and end-to-end tests, the debug hook and how to write new tests. |
| [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md) | What is simplified, approximated or not implemented, and why. |

## Known limitations

The full list is in [docs/KNOWN-LIMITATIONS.md](docs/KNOWN-LIMITATIONS.md). The most important:

- All yachts, data and onboard systems are fictional and simulated.
- Yacht architecture is generated, not hand-modelled by a designer. Superstructures are built from deck-plan walls and dressed with glazing bands, fascias and raked glass, but their sides stay vertical and plan corners square, so they lack the compound curves of a hand-styled superyacht. Sofas, beds and fitted joinery are procedural; armchairs, tables, plants and decor are scanned models.
- Terrain covers about 24 km around each anchorage (finest detail within 4.5 km) and is shaded from satellite imagery rather than modelled vegetation or buildings.
- Movement physics is a purpose-built 2.5D system rather than a rigid-body engine (Rapier was considered and not needed). Hull balconies and some exterior features are visual and cannot be walked on.
- Without `NEXT_PUBLIC_INQUIRY_ENDPOINT`, inquiries are stored only in the visitor's browser and are clearly marked as not sent.

## Licence and attribution

The code is released under the [MIT licence](LICENSE).

- Yacht geometry, interior layouts, water, sound effects and gallery renders are produced by this project's own code.
- Skies (HDRI), material scans and furniture models: [Poly Haven](https://polyhaven.com), CC0 1.0. Each asset, with its authors, is listed in `src/data/assets-manifest.json` and on the site's Credits page (`/credits/`).
- Elevation: [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) (SRTM, GMTED2010, ETOPO1, EU-DEM, Kartverket).
- Imagery: Sentinel-2 cloudless – https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution is shown in the 3D environment panel and on the Credits page.
- Fonts: *Cormorant Garamond* and *Manrope* (SIL Open Font License 1.1), self-hosted at build time through `next/font`.
- Icons: [Lucide](https://lucide.dev) (ISC licence).
- Libraries: Next.js, React, three.js, React Three Fiber, Drei, React Postprocessing, postprocessing, Zustand, GSAP (standard "no charge" licence), Lenis and Tailwind CSS, each under its own licence (see `node_modules/*/LICENSE`).
