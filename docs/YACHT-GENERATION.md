# Yacht generation

Every VELORA yacht is generated in the browser from about 250 lines of data. No 3D model files are downloaded. This document explains the pipeline from parameters to pixels.

```
YachtDefinition.hull ──► HullModel ──► hull mesh, outline, half-width queries
                                   │
DeckPlanData ──────────────────────┴─► compileYacht() ──► CompiledYacht
                                                          │
             ┌───────────────┬───────────────┬────────────┼──────────────┐
             ▼               ▼               ▼            ▼              ▼
        buildYacht()   CollisionWorld   buildNavGraph  buildPlanModel  tours, hotspots,
        (three.js)     (walking)        (A*)           (SVG plans)     camera presets
```

## 1. Parametric hull (`engine/geometry/hullModel.ts`)

The hull is a surface `P(s, u)`:

- `s ∈ [0, 1]` runs from the transom (0) to the stem (1).
- `u ∈ [0, 1]` runs around a section, from the keel centreline (0) to the sheer (1).

Each **section** is a Catmull-Rom curve through a 7-point template. A midship template is chosen by hull style (`planing`, `semi-displacement` or `displacement`) and is blended towards a flared V-shaped bow template as `s` approaches the stem. The blend is controlled by `entry`, `bowFullness` and `flare`. The sections are reparameterised by arc length, so the vertices are evenly spaced around the girth.

These longitudinal curves are smooth functions of `s`:

- **sheer**, from `freeboard`, `sheerAft` and `sheerFwd`
- **keel**, from `draft`, `keelAft` and `stemFootHeight`
- **half-beam**, from `beam`, `transomBeam` and `entry`

Rake terms skew stations near the ends: `bowRake` shapes the stem (negative values give an inverted bow), and `transomRake` gives a raked or reverse transom. `tumblehome` pulls the topsides in near the sheer.

The model answers geometric queries that the rest of the system relies on:

| Query | Used by |
| --- | --- |
| `halfWidthAt(x, y)` | Clipping rooms to the hull, placing hull windows, furniture fitting |
| `levelLine(y)` | Deck outlines for decks inside the hull |
| `outline()` | Main deck shape, deck plans, the yacht silhouette in SVG |
| `sample(s, u)` | Mesh generation, tender hulls (a scaled HullModel), equipment placement |

`hullMesh.ts` turns the model into the shell mesh:

- a station × section grid, with density set by the quality tier (`hullStations`, `hullSections`), plus a coarser second level of detail used beyond about 3 hull lengths
- the transom, the rub rail and the boot stripe and waterline (in the shader, via `onBeforeCompile`)
- spray rails and hull windows
- **openings**: garage doors, beach-club platforms and fold-down balconies are cut out of the shell and replaced by hinged panels that animate

## 2. Deck plans (`data/deck-plans/<slug>.ts`)

A `DeckPlanData` lists the decks from the bottom up. Each deck has:

- `floorY` and `ceilingHeight`
- an **outline**: either `{ kind: 'hull', inset }` (follow the hull at that height) or `{ kind: 'slab', x0, x1, halfBeam, noseStart, aftRadius }` (a superstructure deck)
- `railing` style
- **rooms**: `rect` or `polygon` in plan coordinates (x along the yacht, z across, metres). Plus `kind`, `enclosed`, `clip` (intersect with the outline), `glazing`, `beds`, `curtains`, `highlight`, a description, features, an optional `furnish` recipe and an optional `spawn`.
- **doors**: `at` (a point on a shared edge), `width` and `kind` (`hinged`, `sliding`, `glass-sliding`, `opening`, `watertight`). A `z` of ±50 or more means "on the hull side at this x". Hull doors also take `sill` and `head`.
- **exterior features**: pool, jacuzzi, helipad, sun pads, hardtop, crane, tender…

The plan also lists `stairs` (from deck, to deck, plan rect, ascent direction, style), hull `openings`, and the `highlightTour` order.

## 3. Spatial compiler (`engine/interiors/compile.ts`)

`compileYacht(definition, plan)` produces a `CompiledYacht`:

1. **Outlines.** Hull decks take the hull's level line at the deck height, inset by `inset`, convex-hulled and clipped. Slab decks are generated with a rounded nose and aft corners.
2. **Rooms.** Rectangles and polygons are clipped to the deck outline (`clipPolygonConvex` against `insetConvex` half-planes), which avoids self-intersections near the bow.
3. **Walls** (`walls.ts`). Every room edge is collected, collinear edges are grouped and split at each other's endpoints, and each piece is classified by sampling both sides:
   - `wall`: two different enclosed rooms, or enclosed and open
   - `boundary`: room and outside
   - `open`: two open-deck areas, which gets no wall
4. **Doors** snap to the wall piece they sit on (within 5 cm), or to the hull side for the `|z| ≥ 50` convention. Each door cuts an interval out of the wall, which becomes a door object with a frame and a leaf.
5. **Stairs** cut openings in the floor of the upper deck and in any wall they cross (Liang–Barsky segment clipping).
6. **Windows** are placed on boundary walls by glazing type (`full`, `band`, `porthole`, `hull`, `none`). Adjacent hull windows are merged into long glazing bands.
   **Facade** (`computeFacade`). Walls between an enclosed room and the outside are marked as exterior. Each deck gets one glazing band, from the lowest sill to the highest head of its exterior windows, so the dark bands line up across the superstructure. Forward-facing walls are raked by `exterior.frontRake`: positive values sweep the glass aft over a plinth, and only as far as leaves a 1.2 m walkway in front. The plinth is added to collision. Negative values (the explorer) lean the glass forward under a brow.
7. **Furnishing** (`furnish.ts`). Each room kind has a recipe: beds against the longest solid wall, sofas facing screens, dining tables centred, vanities on bathroom walls, helm consoles at the bow-facing wall, and so on.
   - The `Placer` searches the room's largest inner rectangle, using slices scored by proportion.
   - It respects keep-out zones (door swings, stair approaches, open-deck transitions) and shrinks against walls.
   - Beds fall back through king → queen → double → single until one fits.
8. **Collision** (`buildDeckCollision`). Walls (minus door intervals), boundaries, railings, furniture footprints and equipment solids become 2D segments and polygons. Doors add dynamic segments while closed.
9. **Spawns** are resolved per room. The search starts at the explicit `spawn` or the room centroid and spirals outwards to the nearest point with 0.42 m of clearance from walls, furniture, equipment and stair openings. The visitor faces along the room's longer axis unless a yaw is given.
10. **Connectivity healing.** A navigation graph is built. If a room cannot be reached from the main open deck, the colliding furniture item nearest to its doors (in that room or a neighbour) is removed, and the check repeats. This stops after 40 passes. The unit tests assert that **every room on every yacht is reachable**.
11. **Interactables.** Doors, light switches, curtains, screens, consoles, pool lights and exterior features are collected with positions and labels for the walkthrough and showroom.

`validate.ts` checks the result and reports these codes: `room-overlap`, `room-outside`, `room-duplicate`, `door-orphan` (a door that is not on a wall), `stair-direction`, `stair-narrow`, `stair-steep` and `deck-empty`. The unit tests require zero errors for all six yachts.

## 4. Scene building (`engine/yachts/builder.ts`)

`buildYacht(compiled, library, quality, onProgress)` builds the scene in stages, yielding to the browser between them:

| Stage | Module | Content |
| --- | --- | --- |
| Hull | `hullMesh.ts`, `equipment.ts` | Shell (2 LODs), transom, rub rail and stainless stem band, hull windows shaped per design (`swept` raked parallelograms, `rounded` stadium ends or `rect`) with black frit borders, hinged openings, running gear, anchors seated in recessed pockets, nameplate (CanvasTexture with the visitor's yacht name) |
| Decks | `architecture.ts` | Deck slabs with teak, a sculpted deck-edge fascia (white margin board, rounded top edge, tucked knife-edge face) swept along every superstructure deck and roof, bulwarks, railings chained into continuous runs with evenly spaced stanchions, slim hull-painted swim platforms, stairs, roofs, overhangs |
| Superstructure | `architecture.ts`, `facade.ts` | Walls as merged boxes, windows (frames and glass), doors (animated), coffered ceilings (dropped soffit band with a concealed LED cove), downlights (instanced). Exterior walls are dressed by the **facade**: one continuous band of dark coated glass per deck (black-fritted over structure), mitred exactly at corners, with swept windscreens on a plinth or reverse-raked bridge glass under a brow on forward walls |
| Equipment | `equipment.ts` | Radar arches lofted from elliptical blade sections, tapered masts with platforms and radomes on pedestals, tender (a small HullModel), crane, pool, jacuzzi, helipad, sun pads, a crowned hardtop lofted from a superellipse plan, a wrap-around windscreen that sweeps up to it, electric sunshade, horn cleats, navigation lights |
| Interiors (lazy) | `furniture.ts` | Beds, sofas, tables, chairs, consoles, screens, vanities, galley units, plants, lamps… |

All static geometry goes into a `GeometryBucket` keyed by surface (`hullPaint`, `teak`, `glass`, `stainless`, `fabric`…). At the end, each bucket is merged into one mesh with world-space UVs. A whole deck therefore draws in a few dozen calls, whatever its furniture count. Repeated small items (downlights, deck hardware) use `InstancedMesh`.

Materials come from a shared `MaterialLibrary`. Configurator changes mutate these materials in place (colour, texture, roughness), so changing a hull colour never rebuilds geometry.

## 5. Determinism

The generation is deterministic: seeded random generators (`createRandom`) drive texture noise, plant placement and decorative variety. The same data always gives the same yacht, which is what makes the deck plans, collision and 3D agree, and what lets the unit tests pin down layouts.

## 6. Where to change things

| To change | Edit |
| --- | --- |
| Hull shape | `hull` in `data/yachts/<slug>.ts` |
| Rooms, doors, stairs, decks | `data/deck-plans/<slug>.ts` |
| Furniture rules for a room type | `furnish.ts` recipes |
| Furniture appearance | `engine/yachts/furniture.ts` |
| Exterior equipment | `engine/yachts/equipment.ts` and `exterior` in the yacht definition |
| Superstructure character | `exterior.frontRake` (windscreen rake in degrees), `exterior.fascia` (deck-edge fascia depth) and `exterior.hullWindowStyle` in the yacht definition; `railHeight` per deck in the deck plan |
| Materials and palettes | `engine/materials/palette.ts`, `collections.ts` |

See [ADDING-YACHTS.md](ADDING-YACHTS.md) for a worked example.
