# Architecture

VELORA is a Next.js App Router application that exports to static HTML. The 3D work happens in the browser. Every yacht is generated from data at runtime, and nothing is downloaded as a 3D model.

## Layers

```
┌──────────────────────────────────────────────────────────────────────┐
│  app/            Routes, metadata, static generation                  │
├──────────────────────────────────────────────────────────────────────┤
│  components/     React UI (HTML) + React Three Fiber scene graphs     │
│    experience/   HUDs and panels of the 3D apps                       │
│    three/        <Canvas> wrapper, environment, yacht, scenes         │
│    plans/        SVG deck plans (no WebGL)                            │
├──────────────────────────────────────────────────────────────────────┤
│  stores/         Zustand: settings, configurator, environment,        │
│                  interactions, favourites, compare, walkthrough,      │
│                  scene handles, walkthrough runtime                   │
├──────────────────────────────────────────────────────────────────────┤
│  engine/         Framework-agnostic TypeScript (three.js only)        │
│    geometry → interiors → yachts → (materials, environment)           │
│    physics, controls, optimization, audio, core                       │
├──────────────────────────────────────────────────────────────────────┤
│  data/           Yacht definitions, deck plans, site content          │
└──────────────────────────────────────────────────────────────────────┘
```

- **`engine/` never imports React.** It can be unit-tested in Node. Vitest runs the hull, compiler, collision and navigation code directly.
- **`components/three/`** is a thin layer over the engine. It owns lifecycles (build, dispose), connects stores to engine objects and runs per-frame updates through `useFrame`.
- **`components/experience/`** holds plain HTML interfaces laid over the canvas. They talk to the scene through stores and small imperative APIs (`ShowroomApi`, `PhotoApi`, `WalkthroughController`). React never re-renders per frame.

## One spatial model for everything

Each yacht is described by two data files:

- `data/yachts/<slug>.ts`: the `YachtDefinition` (marketing copy, specifications, hull parameters, exterior style).
- `data/deck-plans/<slug>.ts`: the `DeckPlanData` (decks, outlines, rooms, doors, stairs, hull openings, tour order).

`engine/interiors/compile.ts` turns these into a **`CompiledYacht`**. That is the single source of truth for:

| Consumer | Uses |
| --- | --- |
| 3D builder (`engine/yachts/builder.ts`) | Deck outlines, walls with openings, windows, doors, stairs, furniture, fixtures, interactables |
| Collision (`engine/physics/collision.ts`) | Wall and furniture segments, stair ramps, door segments, deck polygons |
| Navigation (`engine/physics/navigation.ts`) | Walkable grid derived from collision, stair links |
| Deck plans (`engine/interiors/deckPlan.ts` → SVG) | Room polygons, walls, doors, stairs, furniture footprints |
| Tours (`engine/controls/tour.ts`) | Room spawns, highlight order, descriptions |
| Hotspots, camera presets | Bounds, deck heights, feature positions |

The 3D scene, the plans and the collision geometry are derived from the same model, so they cannot disagree. A door drawn in the plan exists in 3D and can be walked through.

## Rendering lifecycle

1. A route such as `/showroom/?yacht=g60` renders `ShowroomExperience` (HTML) and `ShowroomScene` (R3F) inside `ExperienceCanvas`.
2. `ExperienceCanvas`:
   - checks for WebGL 2 (`useWebGLSupport`, which uses `useSyncExternalStore`) and renders the accessible `WebGLUnavailable` fallback when it is missing
   - applies the active quality tier (DPR, antialiasing)
   - pauses the frame loop when the canvas is off-screen or the tab is hidden
   - runs the adaptive `PerformanceGovernor`
   - handles `webglcontextlost` with a recovery dialog that remounts the canvas
3. `YachtModel` calls `loadCompiledYacht(slug)`. That lazily imports the deck-plan module, compiles it and caches the result, then calls `buildYacht()`. Building is staged across animation frames (hull → decks → superstructure → equipment) and reports progress to `ExperienceLoader`.
4. Interiors are built **lazily** per deck (`build.ensureInterior(deckId)`). The walkthrough builds the deck the visitor is on and every deck connected to it by stairs, so arriving by stairs never shows an empty deck. The cut-away builds the deck it shows.
5. Procedural textures are generated in a **Web Worker** (`texture.worker.ts`). Materials start with neutral placeholder textures of the same type and swap the data in when it arrives, so shaders are never recompiled.
6. Lighting is split by zone. Exterior materials use the probe prefiltered from the photographed HDR sky of the current time of day. Interior materials (and the glTF furniture) use a saloon-shaped probe (`materials/interiorProbe.ts`) that `YachtModel` prefilters once per renderer, so cabins receive believable bounce light and mirrors reflect a room.
   The sea is kept out of the yacht by `Ocean`: when the compiled yacht changes it rasterises the hull's half-breadth into a mask texture (`environment/hullMask.ts`), and just before the ocean draws each frame it reads the yacht root's world matrix (buoyancy, heading), so the shader can discard every water fragment inside the hull. Below-waterline windows share the ocean's water colours through `WATER_UNIFORMS`.
7. On unmount or a yacht switch, `build.dispose()` releases every geometry, texture and material owned by the yacht. Shared library materials stay alive and are reused. The e2e suite checks that switching yachts does not accumulate GPU resources.

## State

| Store | Persisted | Purpose |
| --- | --- | --- |
| `settings` | yes (sound excluded) | Experience mode, quality preference and active tier, motion, stable deck, look sensitivity, captions |
| `configurator` | drafts and saved designs | Current configuration per yacht, undo/redo history, saved designs |
| `favorites` | yes | Favourite yachts |
| `compare` | no (the comparison page keeps its selection in the URL) | Yachts queued for comparison from the collection |
| `walkthrough` | progress only | Visited rooms per yacht, last position, mode |
| `environment` | no | Time, location, waves, wind, haze, lighting, clarity |
| `interactions` | no | Doors, lights, curtains, screens, features, night mode, ambient level |
| `scene`, `walkRuntime` | no | Handles to the current compiled yacht, build and controller (references only, never per-frame data) |

Persisted stores use `skipHydration` and are rehydrated after mount (`stores/hydrate.ts`), so server-rendered HTML always matches the first client render.

Values that change every frame (camera, player position, wave phase, sailing speed) live in plain objects or refs (`sailState`, `WalkthroughController`) and never in React state.

## Routing

- `app/page.tsx` is the homepage. It has its own overlay header and mounts the 3D stage only after first paint.
- `app/(site)/…` holds the content pages, with header, footer and Lenis smooth scroll.
- `app/(experience)/…` holds the full-viewport 3D apps, with header only and no page scroll.
- Yacht selection is part of the URL (`?yacht=`), as are configurator designs (`?c=v1.…&n=NAME`), walkthrough start rooms (`?room=`) and tours (`?mode=tour`). All of these can be shared.
- Yacht detail and deck plan pages are statically generated for all six slugs (`generateStaticParams`).

## Workers

| Worker | Job |
| --- | --- |
| `materials/texture.worker.ts` | Wood, teak, stone, marble, leather, fabric, carpet, brushed-metal, water-normal and other procedural textures (seeded, tileable). |
| `physics/navigation.worker.ts` | Builds the navigation grid and runs A* for tap-to-walk and guided tours. Falls back to the main thread when workers are unavailable. |

## Code splitting

- three.js, R3F and the engine are loaded only by the 3D routes and the homepage stage (`next/dynamic`, `ssr: false`).
- Content pages ship no WebGL code.
- Deck-plan modules are imported per yacht (`DECK_PLAN_LOADERS`), so visiting the S18 does not download the X85 layout.
