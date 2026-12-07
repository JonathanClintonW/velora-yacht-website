# Graphics and performance

## Quality tiers

Visitors choose **Automatic**, **Low**, **Medium**, **High** or **Ultra** in *Experience settings*. Every renderer subsystem reads its budget from `engine/optimization/quality.ts`:

| Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Device pixel ratio (clamped to the device) | 0.7–1 | 1–1.25 | 1–1.6 | 1–2 |
| Shadows | off | 1024² | 2048² | 4096² |
| Water reflections | HDR sky | HDR sky + env map (128) | HDR sky + env map (256) | **planar reflection** (wave-distorted) + env map (512) |
| Ocean grid / Gerstner waves | 72² / 2 | 128² / 3 | 192² / 4 | 256² / 5 |
| Procedural texture size | 256 | 512 | 1024 | 2048 |
| Hull stations × sections | 56 × 16 | 96 × 22 | 140 × 30 | 180 × 36 |
| Curve and lathe detail | 0.5× | 0.75× | 1× | 1.25× |
| Post-processing | off (renderer tone mapping) | vignette, SMAA | vignette, SMAA, bloom (emissive) | vignette, SMAA, bloom (emissive) |
| Ambient occlusion (N8AO, half resolution) | off | off | photo studio only (6 samples) | all views (12 samples) |
| Shadow map refresh | — | every 2nd frame | every 2nd frame | every frame |
| Anti-aliasing | off | on | on | on |
| Backdrop density (trees, buildings, terrain detail) | 0.25× | 0.5× | 1× | 1.5× |
| Draw distance | 900 m | 1.8 km | 3.2 km | 5 km |
| Interior point lights | 1 | 2 | 4 | 6 |
| Decorative furniture | no | yes | yes | yes |

Changing tier at runtime takes effect without a reload. The yacht is rebuilt with the new hull detail, textures and furniture budget (the loading indicator shows progress), while resolution, shadows, post-processing, water and lights switch over immediately.

## Realism techniques

Yacht architecture stays generated from data; realism comes from photographic lighting, scanned materials and models, and real environments rather than polygon count:

| Technique | Effect | Where |
| --- | --- | --- |
| **Physically based materials** with clearcoat on painted hulls, superstructures and tenders | Gloss paint with a lacquer layer that reflects the sky | `materials/library.ts` |
| **Coated, reflective window glass** whose tint is the reflectance colour | Glass reads as dark mirror panels instead of flat black | `library.ts`, `palette.ts` |
| **Photographed HDR skies** (Poly Haven, CC0) per time of day, with the sun light's direction, colour and strength measured from each panorama | Exterior light, reflections and image-based lighting all come from a real sky | `scripts/assets/skies.mjs`, `Environment.tsx` `SkyRig` |
| **Real terrain**: elevation tiles and Sentinel-2 imagery around five anchorages, two levels of detail, aerial haze with height falloff | Mountains and coastlines at true scale and colour, fading into the atmosphere | `scripts/assets/terrain.mjs`, `environment/terrain.ts` |
| **Photographic PBR scans** (albedo, normal, roughness) for oak, walnut, linen, leather and marble, tinted by the configurator | Timber, fabric and stone read as real materials | `scripts/assets/textures.mjs`, `library.ts` `loadMaps` |
| **Scanned furniture** (glTF, Meshopt + WebP, instanced) fitted to the layout, plus soft contact shadows under every piece | Interiors look furnished and grounded without AO | `scripts/assets/models.mjs`, `yachts/models.ts` |
| **Interior image-based lighting** from a prefiltered probe shaped like a daylit saloon (glazing bands, sunlit floor, downlights) | Ceilings receive floor bounce; mirrors and lacquer reflect a believable room | `materials/interiorProbe.ts`, `library.setInteriorEnvironment` |
| **Screen-space ambient occlusion** (N8AO: Ultra, and the photo studio from High) | Contact shading in room corners, under furniture and below overhangs. On an integrated GPU it cost 6–11 ms per frame aboard even at half resolution, so High leaves it off outside the photo studio. | `PostFX.tsx` |
| **Normal maps** derived from procedural detail textures (teak caulking, carpet, travertine) where no scan is used | Surface relief on procedural materials | `library.ts` `NORMAL_STRENGTH` |
| **Procedural textures** tuned to real dimensions: 80 mm teak strips with 6 mm caulking, 1.3 m oak boards with grain along the length, directional marble veining | Materials read at the correct scale | `materials/textures.ts` |
| **Night window glow**, varied per pane | Lit accommodation shows through the glass after dark | `library.ts` `glassOuter` |
| **Planar water reflections** (Ultra) and **Gerstner waves** shared with CPU buoyancy | The yacht is mirrored in the sea and rides the same waves the shader draws | `Environment.tsx`, `environment/waves.ts` |

## Automatic quality

`Auto` combines two mechanisms.

1. **Device assessment** (`deviceProfile.ts`) runs once per session and picks a starting tier. It starts from a Medium baseline and adjusts for:
   - the GPU renderer string (raised for discrete and Apple GPUs, lowered for entry-level and software GPUs)
   - CPU cores and device memory
   - high-resolution touch screens
   - maximum texture size
   - the Save-Data header

   It may also *suggest* the lightweight experience (see [ACCESSIBILITY-AND-FALLBACK.md](ACCESSIBILITY-AND-FALLBACK.md)).
2. **Frame monitor** (`frameMonitor.ts`) adapts during use, with hysteresis so it never flip-flops:
   - It tracks an exponential moving average of frame time against a 60 fps target (16.7 ms).
   - **Downgrade** happens after 2.5 s of sustained frames slower than 1.45× the target (about 24 ms, or 41 fps).
   - **Upgrade** happens only after 10 s of frames faster than 0.72× the target (about 12 ms). Each change of direction doubles the next upgrade wait, up to 16×.
   - A 4 s cooldown follows every change. Single spikes are ignored, because the average needs sustained evidence, and frames longer than 0.5 s (tab switches) are discarded.

The active tier is shown in the settings dialog as "Automatic (High)" and so on.

## Optimisation techniques

| Technique | Where |
| --- | --- |
| **Merged geometry per surface**: all static parts of a deck share one mesh per material (with world-space UVs), giving a few dozen draw calls per deck whatever the furniture count | `geometry/kit.ts` `GeometryBucket` |
| **Instancing** for repeated items (ceiling downlights, glTF furniture models, contact shadows) | `architecture.ts`, `models.ts` |
| **Hull level of detail**: a coarse shell beyond about 3 hull lengths | `builder.ts` |
| **Lazy interiors**: deck interiors are built only when the walkthrough or cut-away needs them | `builder.ts` `ensureInterior` |
| **Staged building** across animation frames, with a progress indicator, so the page never freezes | `builder.ts` |
| **Web Workers** for procedural textures and pathfinding | `texture.worker.ts`, `navigation.worker.ts` |
| **Shader stability**: placeholder textures of the final type, so swapping in worker results never recompiles shaders | `textureManager.ts` |
| **Shared material library** mutated in place by the configurator, so material changes never rebuild geometry | `materials/library.ts` |
| **Rendering paused** when the canvas is off-screen or the tab is hidden (`frameloop: 'never'`) | `ExperienceCanvas.tsx` |
| **Shadow scheduling**: the sun's shadow camera is anchored to the yacht, so shadow maps only change when casters move. They refresh every other frame on Medium and High. | `ExperienceCanvas.tsx` `ShadowScheduler` |
| **Lean reflection pass** (Ultra): the mirror view skips interiors (never visible in the sea) and reuses the frame's shadow maps instead of re-rendering them | `Environment.tsx` `Ocean` |
| **Single-pass ambient occlusion**: N8AO's automatic transparency mode is disabled. It re-rendered the scene twice more per frame because of the glass. | `PostFX.tsx` |
| **No per-frame allocations** in render loops: scratch vectors and quaternions are reused | scenes, `Environment.tsx` |
| **Fast texture synthesis**: fractal noise reads precomputed lattice tables. That keeps richer textures at the cost of the old ones and makes water normals 2.6× faster. | `materials/textures.ts` |
| **Interior lights follow the visitor**: real point lights (1 to 6 by tier) are moved to the nearest lit rooms every 0.3 s. Other rooms rely on emissive fixtures, coves and ambient light. | `WalkthroughScene.tsx` |
| **Disposal**: every geometry, texture, material and render target owned by a yacht or scene is released on unmount. The end-to-end suite checks for leaks when switching yachts. | `builder.ts` `dispose()`, `Environment.tsx` |
| **Code splitting**: WebGL code loads only on 3D routes, and deck-plan data loads per yacht | `next/dynamic`, `DECK_PLAN_LOADERS` |
| **Static pages**: content pages are pre-rendered HTML with no WebGL code | Next.js static export |

## Measuring

```bash
npm run build
npm run measure:performance                    # all yachts × all tiers, showroom and walkthrough
PERF_YACHTS=x85 PERF_TIERS=high node scripts/measure-performance.mjs
```

The script prints the WebGL renderer and a Markdown table with these columns:

- time to interactive (yacht built and, in the walkthrough, the visitor placed)
- mean and 95th-percentile frame time over 3 s
- draw calls and triangles per frame (every render pass, including shadow maps, reflections and post-processing)
- live geometries, textures and shader programs

In the browser, add `?debug` to a 3D page and call `window.__VELORA__.info()` in the console for the same counters.

### Results

<!-- measurements:start -->
Measured on 7 December 2026 with `scripts/measure-performance.mjs`, comparing the previous release (5 December) with this visual overhaul:

- **GPU:** Intel UHD Graphics (integrated laptop GPU), through ANGLE on Direct3D 11, Windows 11
- **Browser:** headless Chromium from Playwright
- **Viewport:** 1440×900 at DPR 1, with quality forced to the tier shown (Auto disabled)
- **Scene:** showroom on the water at the default three-quarter view (Amalfi Coast, golden hour: real terrain, HDR sky); walkthrough from the boarding room's opening view
- **Frame times:** sampled for 3 s after a 2.5 s settle. The display is paced at 60 Hz, so 16.6 ms is the floor; p95 values of 33 ms mean individual frames missed a vsync.
- **Draw calls and triangles:** per-frame averages over 60 frames, including shadow, reflection and post-processing passes

**Previous release → this release:**

| View | Tier | Yacht | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles | Textures | Ready (s) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| showroom | high | S18 | 16.6 → 16.7 | 16.8 → 16.8 | 83 → 78 | 169k → 324k | 36 → 46 | 3.1 → 4.4 |
| showroom | high | C24 | 19.6 → 16.6 | 33.4 → 16.8 | 105 → 102 | 173k → 335k | 37 → 49 | 1.6 → 2.4 |
| showroom | high | M32 | 20.1 → 16.6 | 33.4 → 16.7 | 129 → 126 | 173k → 336k | 36 → 46 | 1.7 → 2.4 |
| showroom | high | E42 | 20 → 16.6 | 33.4 → 16.8 | 151 → 148 | 183k → 350k | 38 → 48 | 1.7 → 2.4 |
| showroom | high | G60 | 18.9 → 16.6 | 33.4 → 16.7 | 172 → 169 | 205k → 381k | 38 → 51 | 1.6 → 2.5 |
| showroom | high | X85 | 18.8 → 16.6 | 33.4 → 16.7 | 206 → 203 | 228k → 405k | 37 → 43 | 1.8 → 3 |
| walkthrough | high | S18 | 16.6 → 16.6 | 16.7 → 16.7 | 71 → 68 | 164k → 321k | 36 → 50 | 1.9 → 3 |
| walkthrough | high | C24 | 17.3 → 16.6 | 16.8 → 16.7 | 91 → 93 | 171k → 336k | 37 → 54 | 1.4 → 2.6 |
| walkthrough | high | M32 | 19 → 16.9 | 33.3 → 16.8 | 102 → 79 | 180k → 319k | 39 → 44 | 1.8 → 2.6 |
| walkthrough | high | E42 | 29.7 → 26.3 | 33.4 → 50 | 299 → 172 | 239k → 508k | 41 → 71 | 1.9 → 3.1 |
| walkthrough | high | G60 | 24.9 → 19.5 | 33.4 → 33.4 | 141 → 112 | 252k → 436k | 39 → 59 | 1.8 → 3 |
| walkthrough | high | X85 | 25.3 → 18.3 | 33.4 → 33.3 | 159 → 128 | 310k → 468k | 39 → 53 | 2 → 3.1 |
| showroom | low | S18 | 16.6 → 16.6 | 16.7 → 16.8 | 46 → 41 | 48k → 77k | 10 → 18 | 2.6 → 2.4 |
| showroom | low | X85 | 16.6 → 16.7 | 16.8 → 16.8 | 140 → 137 | 71k → 105k | 11 → 20 | 1.2 → 2.3 |
| showroom | medium | S18 | 16.6 → 16.6 | 16.7 → 16.8 | 67 → 62 | 109k → 177k | 20 → 30 | 2.2 → 3.1 |
| showroom | medium | X85 | 16.6 → 16.6 | 16.7 → 16.7 | 190 → 187 | 163k → 252k | 21 → 31 | 1.4 → 2.4 |
| showroom | ultra | S18 | 25.8 → 28.9 | 50 → 50 | 154 → 144 | 399k → 961k | 45 → 55 | 2.8 → 3.6 |
| showroom | ultra | X85 | 32.5 → 36.1 | 33.4 → 50.1 | 399 → 393 | 577k → 1219k | 45 → 54 | 2.1 → 3.6 |
| walkthrough | low | S18 | 16.6 → 16.6 | 16.7 → 16.8 | 34 → 31 | 45k → 75k | 10 → 21 | 1.7 → 2.1 |
| walkthrough | low | X85 | 16.6 → 16.6 | 16.8 → 16.7 | 84 → 54 | 95k → 101k | 13 → 21 | 1.4 → 2.9 |
| walkthrough | medium | S18 | 16.6 → 16.6 | 16.7 → 16.8 | 55 → 52 | 105k → 174k | 20 → 34 | 1.5 → 2.9 |
| walkthrough | medium | X85 | 18.1 → 16.6 | 33.3 → 16.7 | 143 → 112 | 235k → 317k | 23 → 37 | 1.6 → 3 |
| walkthrough | ultra | S18 | 22.1 → 21.6 | 33.4 → 33.4 | 120 → 112 | 381k → 944k | 46 → 60 | 3.3 → 4.5 |
| walkthrough | ultra | X85 | 40.6 → 32.5 | 66.7 → 49.9 | 261 → 212 | 687k → 1198k | 45 → 62 | 2.7 → 4.1 |

**Full results:**

| View | Tier | Yacht | Ready (s) | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles | Geometries | Textures | Programs |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| View | Tier | Yacht | Ready (s) | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles | Geometries | Textures | Programs |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| showroom | high | S18 | 4.4 | 16.7 | 16.8 | 78 | 324k | 42 | 46 | 19 |
| showroom | high | C24 | 2.4 | 16.6 | 16.8 | 102 | 335k | 60 | 49 | 20 |
| showroom | high | M32 | 2.4 | 16.6 | 16.7 | 126 | 336k | 76 | 46 | 20 |
| showroom | high | E42 | 2.4 | 16.6 | 16.8 | 148 | 350k | 91 | 48 | 19 |
| showroom | high | G60 | 2.5 | 16.6 | 16.7 | 169 | 381k | 106 | 51 | 20 |
| showroom | high | X85 | 3.0 | 16.6 | 16.7 | 203 | 405k | 128 | 43 | 21 |
| walkthrough | high | S18 | 3.0 | 16.6 | 16.7 | 68 | 321k | 48 | 50 | 20 |
| walkthrough | high | C24 | 2.6 | 16.6 | 16.7 | 93 | 336k | 69 | 54 | 20 |
| walkthrough | high | M32 | 2.6 | 16.9 | 16.8 | 79 | 319k | 68 | 44 | 20 |
| walkthrough | high | E42 | 3.1 | 26.3 | 50.0 | 172 | 508k | 143 | 71 | 23 |
| walkthrough | high | G60 | 3.0 | 19.5 | 33.4 | 112 | 436k | 103 | 59 | 24 |
| walkthrough | high | X85 | 3.1 | 18.3 | 33.3 | 128 | 468k | 125 | 53 | 23 |
| showroom | low | S18 | 2.4 | 16.6 | 16.8 | 41 | 77k | 41 | 18 | 13 |
| showroom | low | X85 | 2.3 | 16.7 | 16.8 | 137 | 105k | 127 | 20 | 15 |
| showroom | medium | S18 | 3.1 | 16.6 | 16.8 | 62 | 177k | 42 | 30 | 16 |
| showroom | medium | X85 | 2.4 | 16.6 | 16.7 | 187 | 252k | 128 | 31 | 18 |
| showroom | ultra | S18 | 3.6 | 28.9 | 50.0 | 144 | 961k | 43 | 55 | 41 |
| showroom | ultra | X85 | 3.6 | 36.1 | 50.1 | 393 | 1219k | 129 | 54 | 45 |
| walkthrough | low | S18 | 2.1 | 16.6 | 16.8 | 31 | 75k | 31 | 21 | 14 |
| walkthrough | low | X85 | 2.9 | 16.6 | 16.7 | 54 | 101k | 51 | 21 | 15 |
| walkthrough | medium | S18 | 2.9 | 16.6 | 16.8 | 52 | 174k | 48 | 34 | 17 |
| walkthrough | medium | X85 | 3.0 | 16.6 | 16.7 | 112 | 317k | 125 | 37 | 20 |
| walkthrough | ultra | S18 | 4.5 | 21.6 | 33.4 | 112 | 944k | 49 | 60 | 41 |
| walkthrough | ultra | X85 | 4.1 | 32.5 | 49.9 | 212 | 1198k | 118 | 62 | 44 |

What this shows:

- **High holds 60 fps in every showroom** (16.6 ms, the display cap) while rendering real terrain, the photographed sky and the 9-wave ocean; the previous release ran C24–X85 at 18.8–20.1 ms. Low and Medium stay at the 16.6 ms cap everywhere.
- **Walkthroughs on High got faster**: X85 25.3 → 18.3 ms, G60 24.9 → 19.5 ms, E42 29.7 → 26.3 ms. Furniture models are instanced (one draw call per model part per deck) and the terrain shader skips its rock detail on gentle slopes and beyond 3 km. The opening view of each room also changed (rooms now open on their main furniture group), so walkthrough rows compare slightly different viewpoints.
- **Triangles roughly doubled** (terrain meshes of 80–170k triangles, scanned furniture of 3–14k triangles per model). On this GPU that is not the bottleneck; fragment cost is.
- **Ultra is 3–4 ms slower in the showroom** (planar reflections now include the terrain and are sampled four times to break up the mirror image) and **8 ms faster in the X85 walkthrough**. Ultra targets dedicated GPUs; Auto steps down on weaker hardware.
- **Time to ready grew by 0.6–1.4 s** (to 2.1–4.5 s from a local server): the HDR sky, terrain heights and satellite imagery (about 0.8 MB for one location on High, 0.7 MB on Low and Medium) download and three more shader programs (ocean, terrain, PMREM blur) compile. Furniture models (3 MB in total) stream in only when an interior is first built.
- **Profiling notes.** The heaviest load-time cost on this machine is shader compilation (about 3 s for 24 programs on Low, led by the PMREM blur, the ocean and the terrain). Spawn-view selection was optimised from 3.6 s to 0.17 s of the X85's compile time after profiling. Measurements taken while stray headless browsers were still rendering in the background were discarded.
<!-- measurements:end -->

### Reading the numbers

- Frame times in automated (headless) Chromium are paced by the compositor, not the display. Treat them as relative comparisons between tiers and yachts. Absolute frame rates on a real display can differ.
- *Ready* is the time from navigation until the yacht is compiled and built (and, in the walkthrough, the visitor is placed), served from a local server. Material scans (and procedural textures on Low) keep streaming in for a moment afterwards, and furniture models load the first time an interior is built. On a real network, add the download time for the 3D code (see [Bundle size](#bundle-size)).
- The walkthrough builds interiors for the current deck and the decks connected to it by stairs. Further decks are built as the visitor approaches them.

## Web Vitals (standard pages)

```bash
npm run build
npm run measure:vitals                         # mobile profile (4× CPU slowdown, slow 4G)
VITALS_PROFILE=desktop npm run measure:vitals
```

The script measures each page three times with Chromium's performance observers and reports the median:

- FCP and LCP
- CLS
- an INP proxy: the longest event-timing entry for a real click on the page
- total blocking time after FCP
- JavaScript transferred

These are lab numbers from one machine. The targets in the specification (LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 at the 75th percentile) are field metrics, so confirm them with real-user monitoring after deployment.

<!-- vitals:start -->
> **7 December 2026 (visual overhaul).** A re-measurement was taken with the laptop on battery power. Every page, including pages the overhaul did not change (contact, finder, deck plans), measured 1.5–2× slower than below, and run-to-run variation was large (for example 1.7–3.2 s of blocking time on the unchanged contact page). Blocking every image request did not improve FCP or LCP on any page, so the new hero renders are not the cause. CLS stayed at 0.000 on every page except Compare (0.002 mobile, 0.015 desktop), because each render has intrinsic dimensions. The table below therefore remains the reference until it is re-measured on mains power.

Measured on 4 December 2026 against the static export served locally:

- **Mobile profile:** Pixel 7 emulation, 4× CPU slowdown, 1.6 Mbps download and 150 ms round trip (similar to Lighthouse's mobile throttling)

| Page | FCP (ms) | LCP (ms) | CLS | INP proxy (ms) | TBT (ms) | JS transferred (KB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/?nowebgl` | 2976 | 2976 | 0.000 | 120 | 338 | 721 |
| `/yachts/` | 2864 | 2864 | 0.000 | 72 | 233 | 815 |
| `/yachts/g60/` | 2948 | 2948 | 0.000 | 64 | 238 | 721 |
| `/deck-plans/g60/` | 2808 | 2808 | 0.000 | 88 | 189 | 730 |
| `/compare/` | 2704 | 2704 | 0.002 | 88 | 832 | 827 |
| `/finder/` | 2888 | 2888 | 0.000 | 64 | 221 | 728 |
| `/contact/` | 2680 | 2680 | 0.000 | 88 | 195 | 729 |

- **Desktop profile:** 1350×940, no CPU slowdown, 10 Mbps and 40 ms round trip

| Page | FCP (ms) | LCP (ms) | CLS | INP proxy (ms) | TBT (ms) | JS transferred (KB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/?nowebgl` | 552 | 552 | 0.000 | 88 | 14 | 817 |
| `/yachts/` | 572 | 572 | 0.000 | 40 | 1 | 833 |
| `/yachts/g60/` | 640 | 640 | 0.000 | 32 | 0 | 817 |
| `/deck-plans/g60/` | 552 | 552 | 0.000 | 24 | 0 | 836 |
| `/compare/` | 508 | 508 | 0.026 | 32 | 0 | 845 |
| `/finder/` | 516 | 516 | 0.000 | 32 | 2 | 833 |
| `/contact/` | 560 | 560 | 0.000 | 40 | 2 | 817 |

The *JS transferred* column is uncompressed, because the local test server does not compress. See [Bundle size](#bundle-size) for what a compressing host sends.

What this shows:

- **CLS is effectively zero.** Two fixes made this so. Before them, the contact, comparison, detail and deck-plan pages measured 0.24–0.32.
  - The site's `loading.tsx` streamed every pre-rendered page behind a fallback, which was swapped for the content after first paint. It was removed; content pages are pre-rendered and prefetched, so they need no loading state.
  - The form and comparison tool read the URL with `useSearchParams`, which makes them client-only in a static export. They now use `useLocationSearch`, so they are in the HTML and adapt to the URL after hydration.
- **LCP equals FCP**: the largest element is text in the first paint, with no late-loading hero.
  - On desktop LCP is 0.5–0.6 s.
  - Under the harsh mobile profile it is 2.7–3.0 s, just over the 2.5 s target, which is a field (75th percentile) metric. Most of that time is the round trips for HTML, CSS and fonts at 150 ms each. A CDN with HTTP/2 or HTTP/3 and compression shortens it.
- **Interactions respond within 24–120 ms** (INP proxy), well under 200 ms.
- **The comparison page has the highest blocking time** on the mobile profile (about 830 ms TBT). It compiles three yachts in the browser to draw their deck plan previews, which is the cost of deriving plans from the live spatial model.
<!-- vitals:end -->

## Bundle size

JavaScript loaded by each route, as served from `out/`. The local server sends files uncompressed; static hosts compress them (gzip or brotli), and the compressed columns show what visitors actually download.

<!-- bundle:start -->
Measured on 7 December 2026 (previous release in brackets, gzip).

| Page | JS files | JS raw (KB) | JS gzip (KB) | JS brotli (KB) |
| --- | ---: | ---: | ---: | ---: |
| `/` | 32 | 2278 | 751 (741) | 653 |
| `/yachts/` | 22 | 829 | 275 (274) | 238 |
| `/yachts/g60/` | 21 | 813 | 268 (268) | 233 |
| `/deck-plans/g60/` | 22 | 832 | 275 (275) | 239 |
| `/contact/` | 21 | 813 | 268 (268) | 233 |
| `/showroom/` | 34 | 2280 | 743 (733) | 645 |
| `/walkthrough/` | 34 | 2245 | 735 (732) | 638 |

- **Content pages load about 230–240 KB of brotli-compressed JavaScript**, unchanged by the redesign: the renders are plain `<img>` elements (responsive WebP, 30–110 KB each, explicit dimensions, lazy below the fold).
- **3D routes load about 640 KB brotli**, about 10 KB more than before: the terrain builder, the HDR sky and ocean shaders and the furniture placement code. The glTF loader and Meshopt decoder (about 25 KB gzip) are split out and only load when an interior is first built.
- **Asset downloads** (not JavaScript): one sky panorama (0.1–0.5 MB; the night sky is the largest), one location's terrain (about 0.7 MB on Low and Medium, 0.8 MB on High and Ultra), material scans (up to 1 MB, Medium and above) and, in interiors, furniture models (up to 3 MB). The 3D applications do not prefetch other pages, so content-page hero images never compete with them.
- The homepage loads the 3D code only after first paint and in idle time, and never in lightweight mode.
<!-- bundle:end -->

## Tuning guide

| Symptom | First lever |
| --- | --- |
| GPU-bound (frame time scales with resolution) | Lower the DPR range of the tier, or disable SMAA or bloom |
| Many draw calls | Check that new geometry goes through a `GeometryBucket` rather than individual meshes |
| Slow first load | Shader compilation (ocean, terrain, PMREM) and the sky and terrain downloads dominate; later yacht switches reuse them. Reduce `textureSize` for procedural textures. |
| Hitches when entering a deck | Expected once per deck (lazy interior). Lower `decorativeFurniture` on weak devices. |
| Memory growth | Run the yacht-switching e2e test. Every new resource must be disposed in `dispose()`. |
