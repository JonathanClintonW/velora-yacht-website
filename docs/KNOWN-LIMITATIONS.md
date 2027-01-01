# Known limitations

This list covers what VELORA simplifies, approximates or does not do, and why.

## Content and data

- **Everything is fictional.** The brand, yachts, specifications, prices, charter rates, the designer credit and onboard systems are concept data. The site says so in the footer, on every specification block and in the forms.
- **No real inquiry backend.** Without `NEXT_PUBLIC_INQUIRY_ENDPOINT`, inquiries are stored only in the visitor's browser and labelled *not sent* (see [BACKEND-INTEGRATION.md](BACKEND-INTEGRATION.md)). There are no accounts: favourites and saved designs live in `localStorage` on one device.
- **Brochures are generated HTML pages** (printable to PDF from the browser), not designed PDF files.

## 3D geometry and rendering

- **Generated architecture, not designer surfacing.** Hulls are smooth parametric surfaces. Superstructures are still extruded from the deck-plan walls: the facade dresses them in continuous glazing bands, sculpted deck-edge fascias, swept or reverse-raked forward glass and lofted hardtops and arches, but side walls stay vertical and plan corners stay square, so they lack the compound curves of a hand-styled superyacht. Sofas, beds and fitted joinery are procedural (with cushions, plinths, tufted headboards); armchairs, coffee and dining pieces, plants, vases and sculptures are scanned CC0 models. Up close, the procedural upholstery lacks stitching and soft folds.
- **Photographic assets are a curated set.** Skies, five material scans and thirteen furniture models come from Poly Haven (CC0); terrain from public elevation data and Sentinel-2 imagery (see the Credits page). Teak decking, carpet, travertine, dark marbles and metals still use procedural textures, and the Low tier uses procedural textures throughout. Models use Meshopt geometry and WebP textures rather than KTX2, so textures are decoded to uncompressed GPU memory (about 60 MB for a fully furnished interior).
- **Exterior glass is opaque.** Windows are reflective coated glass and glow at night, but you cannot see into the accommodation from outside (interiors are only built when visited). Pools and underwater windows use stylised shaders, not real refraction or caustics.
- **Planar reflections only on Ultra.** Lower tiers reflect the photographed sky and environment map, so the yacht is not mirrored in the water there.
- **Terrain is a height field.** Coastlines are real (elevation data at roughly 23 m resolution within 4.5 km of the anchorage, about 60 m beyond, with satellite imagery up to ~4 m per pixel). The mesh is a 25–62 m inner patch and a 125–250 m outer ring, with per-pixel normals from the elevation data and procedural erosion detail below its resolution, so ridgelines are smooth but relief finer than about 25 m is synthesised, not measured. There are no modelled trees, buildings or harbours: towns and forests are colour in the imagery, and night-time town lights are synthesised from it. Shorelines are slightly steepened so the coast meets the water cleanly, and the yacht always sits at the same anchorage rather than navigating the real chart. Terrain self-shadowing is ray-marched through the height field on High and Ultra only; Low and Medium approximate it by dimming direct sun as it sets.
- **Skies are static panoramas.** Each time of day is one photographed HDR sky, so clouds do not drift and intermediate times are not interpolated.
- **Interior lighting is approximated.** A prefiltered probe shaped like a daylit saloon provides bounce light and the reflections in mirrors and lacquer, soft contact shadows ground the furniture, screen-space ambient occlusion (Ultra, and the photo studio from High) adds contact shading, and a limited number of point lights per tier (1 to 6) follows the visitor. There is no ray-traced global illumination or baked lightmaps, so light does not spill realistically from one room into the next, and the probe does not change when room lights are switched off.
- **Spiral staircases are not generated.** All stairs are straight flights (interior, exterior or ladder style). Layouts that would need a spiral use a straight flight in a stair hall.

- **Water is a surface, not a volume.** The sea is kept out of the hull by a mask of the hull's half-breadth (`environment/hullMask.ts`), so no enclosed space ever shows sea water, but there is no underwater camera: the sea below the surface is only seen through below-waterline windows (a volumetric look computed in the window's shader, without real refraction or caustics) and, through hull windows at the waterline, as the underside of passing crests. On coarse hull tiers (Low) the mask tolerates up to about 12 cm of water inside the true hull line so no gap opens against the faceted mesh; it is never visible from inside because cabin linings are inset further.
- **Waves are a Gerstner spectrum** (4 to 12 components by tier, shaded per pixel with footprint filtering), not an FFT ocean: there is no breaking, spray or interaction with the coast beyond colour from the satellite imagery.

## Walkthrough and physics

- **2.5D movement, not a physics engine.** The specification suggested Rapier "where necessary". A purpose-built 2.5D system turned out sufficient: circle-versus-segment collision on deck polygons with stair ramps and door segments. It avoids a ~1 MB WebAssembly download and gives exact agreement with the deck plans. As a consequence:
  - The visitor cannot jump, crouch or climb furniture.
  - Objects cannot be pushed or picked up.
  - Buoyancy affects the yacht as a rigid body (heave, pitch, roll from sampled waves), not individual floating objects.
- **Not every space is walkable.** Hull balconies, the tender garage interior, engine rooms, crew-only technical spaces, mast platforms and the helipad surface on some yachts are visual only. Fold-down platforms and balconies animate but are not part of the walkable deck.
- **Furniture is fixed by layout rules.** "Furniture configurations" are preset transformations of individual pieces: convertible tables rise from coffee to dining height, and sun-lounger backrests raise or flatten. Free rearranging is not supported.
- **Tap-to-navigate** paths are computed on a 0.2 m grid. Very tight gaps that a person could squeeze through may be treated as blocked.

## Simulations

- **Sailing is a visual simulation.** Speed, acceleration, turning and wake are tuned to look plausible for each yacht's size and category. They are not hydrodynamic models. The navigation console, radar and instrument readouts are illustrative.
- **Onboard systems** (lights, screens, curtains, consoles and audio) are simulations, labelled as such in the interface.
- **Sound** is synthesised with the Web Audio API (no samples). It is deliberately minimal and off by default.

## Platform and performance

- **WebGL 2 is required for the 3D views.** WebGPU is not used. Everything else, including deck plans, specifications, comparison and forms, works without WebGL.
- **3D performance was last measured on a dedicated GPU only** (RTX 3060 Ti: every tier at the 144 Hz cap, 1–2.6 ms uncapped). The per-pixel ocean and terrain shading added in the photorealism refinement have not been measured on integrated or mobile GPUs; the adaptive governor steps quality down when frame times stay high.
- **Low-end phones** run the Low tier with shadows, reflections and post-processing disabled. The largest yachts (G60, X85) can still drop below 30 fps in the walkthrough on older devices. The adaptive governor reduces quality, and the lightweight mode is suggested.
- **Safari / iOS** has not been tested on real hardware during development. WebKit's WebGL 2 is supported in principle, but pointer lock is unavailable in some contexts on iPad. Drag-to-look and touch controls are the fallback.
- **Mobile LCP in lab conditions** is 2.7–3.2 s under a slow-4G, 4× CPU profile, slightly above the 2.5 s field target. On faster connections it is well under it (see [GRAPHICS-AND-PERFORMANCE.md](GRAPHICS-AND-PERFORMANCE.md)). Field data from real visitors has not been collected.
- **Static export trade-offs.** No image optimisation service: gallery images are pre-sized WebP. No server-side redirects or headers: configure them at the host. In-app navigation needs the flattened segment payloads that `npm run build` produces (see the README).

## Accessibility

- Automated axe checks pass. Every interface is designed for keyboard use, and the end-to-end tests drive the main flows (forms, menus, deck plans, configurator, walkthrough movement) through accessible roles. A **full manual audit with screen readers** (NVDA, JAWS, VoiceOver, TalkBack) and with users with disabilities has not been carried out.
- 3D views are inherently visual. Their information is mirrored in HTML (room names and descriptions, deck plans, specifications, captions), but the spatial experience itself cannot be conveyed non-visually.

## Testing

- End-to-end tests run on Chromium only. Firefox and WebKit projects can be added in `playwright.config.ts`, but they have not been run.
- GPU-dependent visuals are not screenshot-tested, because output differs between GPUs and drivers. Tests assert on scene state instead.
