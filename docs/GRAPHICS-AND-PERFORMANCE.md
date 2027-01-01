# Graphics and performance

## Quality tiers

Visitors choose **Automatic**, **Low**, **Medium**, **High** or **Ultra** in *Experience settings*. Every renderer subsystem reads its budget from `engine/optimization/quality.ts`:

| Setting | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Device pixel ratio (clamped to the device) | 0.7–1 | 1–1.25 | 1–1.6 | 1–2 |
| Shadows | off | 1024² | 2048² | 4096² |
| Water reflections | HDR sky | HDR sky + env map (128) | HDR sky + env map (256) | **planar reflection** (wave-distorted) + env map (512) |
| Ocean grid / Gerstner components (shaded per pixel) | 72² / 4 | 128² / 6 | 192² / 9 | 256² / 12 |
| Terrain mesh: near patch / far ring spacing | 62.5 m / 250 m | 62.5 m / 125 m | 31 m / 125 m | 25 m / 125 m |
| Terrain shading | imagery, rock darkening | + erosion relief | + ray-marched sun shadows | + ray-marched sun shadows |
| Procedural texture size | 256 | 512 | 1024 | 2048 |
| Hull stations × sections | 56 × 16 | 96 × 22 | 140 × 30 | 180 × 36 |
| Curve and lathe detail | 0.5× | 0.75× | 1× | 1.25× |
| Post-processing | off (renderer AgX tone mapping) | AgX, light grade, vignette, SMAA | AgX, light grade, vignette, SMAA, bloom (emissive) | AgX, light grade, vignette, SMAA, bloom (emissive) |
| Ambient occlusion (N8AO, half resolution) | off | off | photo studio only (6 samples) | all views (12 samples) |
| Shadow map refresh | — | every 2nd frame | every 2nd frame | every frame |
| Anti-aliasing | off | on | on | on |
| Detail draw distance (wave geometry, terrain relief) | 1.8 km | 3.2 km | 5 km | 7 km |
| Interior fill lights (downward spots following the visitor) | 1 | 2 | 4 | 6 |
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
| **Hull water exclusion**: the hull's half-breadth is rasterised into a small float texture; the ocean shader transforms each water fragment into hull space with the yacht's live matrix and discards it inside the hull | No sea water in cabins below the waterline, the beach club, garages or cut-away views, at any wave height, pose or camera angle, while the sea stays visible through windows; the same distance drives a hull-contact foam line | `environment/hullMask.ts`, `shaders.ts` |
| **Per-pixel ocean**: every Gerstner component shaded per pixel with footprint filtering (unresolved slope becomes roughness), geometry displacing only the waves its cells can carry, ripple normals only at small scales and domain-warped, phases decorrelated, a two-system sea (swell plus wind sea) | No tiling blotches or aliasing sparkle; distant water gets the broad, soft glitter of a real sea | `environment/waves.ts`, `shaders.ts` |
| **Superstructure facade**: continuous coated-glass bands (black-fritted over structure), sculpted deck-edge fascias, swept or reverse-raked forward glass | Decks read as the horizontal bands of a real yacht rather than walls with holes | `yachts/facade.ts`, `architecture.ts` |
| **Coated glazing**: near-black dielectric body with about 15 % reflectance (specular colour) | Glass mirrors the sky at grazing angles instead of reading as matte black | `materials/library.ts` |
| **Terrain normals and shadows**: per-pixel normals from the elevation data, erosion relief, height-field ray-marched sun shadows (High/Ultra) | Mountains show ridges, gullies and long evening shadows instead of mesh facets | `environment/terrain.ts` |
| **AgX tone mapping** with a light contrast and saturation grade | Natural highlight roll-off (sun, glints, sky) without ACES hue shifts | `PostFX.tsx`, `ExperienceCanvas.tsx` |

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
Measured on 7 December 2026 with `scripts/measure-performance.mjs` after the photorealism refinement (water exclusion, per-pixel ocean, facade, terrain normals and shadows, AgX):

- **GPU:** NVIDIA GeForce RTX 3060 Ti through ANGLE on Direct3D 11, Windows 11. The previous measurements (in this file's Git history) were taken on an integrated Intel UHD GPU, so the two sets are **not comparable**.
- **Browser:** headless Chrome 1440×900 at DPR 1, quality forced to the tier shown.
- **Scene:** showroom at the default three-quarter view (Amalfi Coast, golden hour: real terrain, HDR sky); walkthrough from the boarding room's opening view.
- **Frame times:** sampled for 3 s after a 2.5 s settle. With vsync on, every configuration below ran at the display cap of this machine (6.9 ms, 144 Hz), so the second table repeats the heaviest configurations with `PERF_UNCAPPED=1` (vsync and frame-rate limit disabled) to show the actual cost.

| View | Tier | Yacht | Ready (s) | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles | Geometries | Textures | Programs |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| showroom | high | S18 | 1.7 | 6.9 | 7.2 | 78 | 408k | 43 | 51 | 18 |
| showroom | high | C24 | 1.1 | 6.9 | 7.1 | 106 | 436k | 64 | 54 | 20 |
| showroom | high | M32 | 1.0 | 6.9 | 7.2 | 130 | 431k | 81 | 51 | 20 |
| showroom | high | E42 | 1.1 | 6.9 | 7.2 | 151 | 424k | 96 | 53 | 19 |
| showroom | high | G60 | 1.1 | 6.9 | 7.2 | 172 | 480k | 111 | 56 | 20 |
| showroom | high | X85 | 1.2 | 6.9 | 7.2 | 208 | 513k | 135 | 52 | 21 |
| walkthrough | high | S18 | 1.3 | 6.9 | 7.2 | 64 | 399k | 45 | 55 | 19 |
| walkthrough | high | C24 | 1.0 | 6.9 | 7.2 | 93 | 433k | 72 | 59 | 20 |
| walkthrough | high | M32 | 1.1 | 6.9 | 7.2 | 78 | 402k | 66 | 49 | 20 |
| walkthrough | high | E42 | 1.1 | 6.9 | 7.2 | 174 | 582k | 147 | 76 | 23 |
| walkthrough | high | G60 | 1.2 | 6.9 | 7.2 | 110 | 520k | 102 | 64 | 24 |
| walkthrough | high | X85 | 1.2 | 6.9 | 7.2 | 126 | 562k | 124 | 58 | 23 |
| showroom | low | S18 | 1.4 | 6.9 | 7.2 | 42 | 113k | 42 | 21 | 12 |
| showroom | low | X85 | 1.0 | 6.9 | 7.2 | 144 | 154k | 134 | 23 | 15 |
| walkthrough | low | S18 | 0.9 | 6.9 | 7.2 | 28 | 107k | 28 | 24 | 13 |
| walkthrough | low | X85 | 1.0 | 6.9 | 7.2 | 54 | 142k | 51 | 24 | 15 |

Uncapped (`PERF_UNCAPPED=1`), same machine:

| View | Tier | Yacht | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| showroom | medium | X85 | 1.0 | 1.3 | 192 | 323k |
| showroom | high | G60 | 1.0 | 1.4 | 172 | 480k |
| showroom | high | X85 | 1.1 | 1.5 | 208 | 513k |
| showroom | ultra | G60 | 2.4 | 2.8 | 331 | 1289k |
| showroom | ultra | X85 | 2.6 | 3.4 | 403 | 1384k |
| walkthrough | high | X85 | 0.9 | 1.2 | 126 | 562k |
| walkthrough | ultra | X85 | 1.7 | 2.1 | 209 | 1317k |

What this shows:

- **On a mid-range dedicated GPU every tier holds the display cap with large headroom.** The heaviest scene (X85 showroom on Ultra: planar reflections, 12-sample ambient occlusion, 1.4 M triangles per frame across all passes) renders in 2.6 ms; High stays near 1 ms.
- **Draw calls barely changed** (the facade, fascias and frit borders merge into the existing per-surface buckets; the new glass surface adds one call per deck shell). Triangles grew mainly with the terrain's denser near-field patch (about 40–90k more on High).
- **Ready times of 0.9–1.7 s** from a local server include building the hull mask and the terrain normal maps (a few milliseconds each).
- **Not measured: integrated and mobile GPUs.** The per-pixel ocean (9–12 wave components per fragment), the terrain's erosion relief and ray-marched shadows add fragment cost that matters most on integrated GPUs. Low and Medium skip the shadows, and Low skips the relief; the adaptive governor (`Auto`) steps down when frame times stay high. Re-run `npm run measure:performance` on the target hardware before relying on these figures.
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
Measured on 7 December 2026 against the static export served locally (`CHROME_PATH` set to an installed Chrome), median of 3 runs:

- **Mobile profile:** Pixel 7 emulation, 4× CPU slowdown, 1.6 Mbps download and 150 ms round trip (similar to Lighthouse's mobile throttling)

| Page | FCP (ms) | LCP (ms) | CLS | INP proxy (ms) | TBT (ms) | JS transferred (KB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/?nowebgl` | 2932 | 2932 | 0.000 | 72 | 161 | 722 |
| `/yachts/` | 2948 | 2948 | 0.000 | 56 | 142 | 822 |
| `/yachts/g60/` | 3068 | 3160 | 0.000 | 56 | 144 | 722 |
| `/deck-plans/g60/` | 2880 | 2880 | 0.000 | 72 | 135 | 731 |
| `/compare/` | 2832 | 2832 | 0.002 | 56 | 621 | 824 |
| `/finder/` | 2740 | 2740 | 0.000 | 56 | 142 | 729 |
| `/contact/` | 2852 | 3100 | 0.000 | 72 | 126 | 730 |

- **Desktop profile:** no CPU slowdown, 10 Mbps, 40 ms round trip

| Page | FCP (ms) | LCP (ms) | CLS | INP proxy (ms) | TBT (ms) | JS transferred (KB) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `/?nowebgl` | 528 | 528 | 0.000 | 24 | 0 | 824 |
| `/yachts/` | 532 | 532 | 0.000 | 24 | 0 | 841 |
| `/yachts/g60/` | 572 | 572 | 0.000 | 16 | 0 | 824 |
| `/deck-plans/g60/` | 524 | 524 | 0.000 | 16 | 0 | 843 |
| `/compare/` | 508 | 508 | 0.002 | 16 | 0 | 852 |
| `/finder/` | 484 | 484 | 0.000 | 16 | 0 | 841 |
| `/contact/` | 520 | 520 | 0.000 | 16 | 0 | 824 |

Notes on this run: the regenerated renders carry more detail and first encoded about 40 % larger, which pushed the G60 page's mobile LCP (its hero render) to 4.6 s; re-encoding them (WebP quality 74, effort 6) brought the whole set from 4.1 MB to 2.65 MB, smaller than before, and LCP back to 3.2 s.

What this shows:

- **CLS is effectively zero.** Two fixes made this so. Before them, the contact, comparison, detail and deck-plan pages measured 0.24–0.32.
  - The site's `loading.tsx` streamed every pre-rendered page behind a fallback, which was swapped for the content after first paint. It was removed; content pages are pre-rendered and prefetched, so they need no loading state.
  - The form and comparison tool read the URL with `useSearchParams`, which makes them client-only in a static export. They now use `useLocationSearch`, so they are in the HTML and adapt to the URL after hydration.
- **LCP equals FCP on most pages**: the largest element is text in the first paint. On the yacht detail page the hero render becomes the largest element about 0.1 s after first paint (it is eager and high priority); on the contact page the largest element also lands about 0.25 s after first paint (the element has not been profiled).
  - On desktop LCP is 0.48–0.57 s.
  - Under the harsh mobile profile it is 2.7–3.2 s, just over the 2.5 s target, which is a field (75th percentile) metric. Most of that time is the round trips for HTML, CSS and fonts at 150 ms each. A CDN with HTTP/2 or HTTP/3 and compression shortens it.
- **Interactions respond within 16–72 ms** (INP proxy), well under 200 ms.
- **The comparison page has the highest blocking time** on the mobile profile (about 620 ms TBT). It compiles three yachts in the browser to draw their deck plan previews, which is the cost of deriving plans from the live spatial model.
<!-- vitals:end -->

## Bundle size

JavaScript loaded by each route, as served from `out/`. The local server sends files uncompressed; static hosts compress them (gzip or brotli), and the compressed columns show what visitors actually download.

<!-- bundle:start -->
> This table is from the previous release and was not re-measured for the photorealism refinement. The JavaScript transferred by the content pages in the Web Vitals tables above (722–852 KB uncompressed through the local server) is the current figure.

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
