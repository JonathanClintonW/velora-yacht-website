# Adding a yacht

A new yacht needs two data files and four one-line registrations. No 3D modelling is needed: the hull, decks, interiors, collision, navigation, deck plans, tours and hotspots are all generated from the data.

This guide adds a fictional **VELORA T28** tri-deck yacht as an example.

## 1. Register the slug

`src/types/yacht.ts`:

```ts
export type YachtSlug = 's18' | 'c24' | 'm32' | 't28' | 'e42' | 'g60' | 'x85';
export const YACHT_SLUGS: readonly YachtSlug[] = ['s18', 'c24', 'm32', 't28', 'e42', 'g60', 'x85'];
```

The order of `YACHT_SLUGS` is the order used in the collection, switchers and comparison.

TypeScript now reports every `Record<YachtSlug, …>` that is missing the new entry, which is the checklist for the next steps.

## 2. Write the definition

Create `src/data/yachts/t28.ts`. Copy the yacht closest in size (here `m32.ts`) and change:

| Field | Notes |
| --- | --- |
| `name`, `model`, `category`, `tagline`, `description` | Marketing copy. Keep the fictional framing. |
| `specs` | Length, beam, guests, cabins, `decks` (must equal the number of decks in the plan), speeds, range, prices. These are concept figures. |
| `amenities`, `highlights` | Shown on the detail page and in comparisons. |
| `suitability` | 0–1 scores used by the yacht finder (`utils/recommend.ts`). |
| `hull` | Parametric hull (see below). |
| `exterior` | Railing style, glass bands, spray rails, hull windows, roof overhang, number of radar domes. |
| `defaultCollection` | Starting design collection in the configurator. |

Then add it to `src/data/yachts/index.ts`:

```ts
import { t28 } from './t28';
export const YACHTS: Record<YachtSlug, YachtDefinition> = { s18, c24, m32, t28, e42, g60, x85 };
```

### Shaping the hull

Start from a similar hull and adjust one parameter at a time while watching the showroom (`npm run dev`, then `/showroom/?yacht=t28`).

| Parameter | Effect |
| --- | --- |
| `length`, `beam`, `draft`, `freeboard` | Main proportions (metres). |
| `style` | `planing` (flat run, hard chine), `semi-displacement` or `displacement` (round bilge). |
| `sheerAft`, `sheerFwd` | Height of the sheer line at the transom and stem, relative to amidships. |
| `bowRake`, `bow` | Stem rake. Negative `bowRake` gives an inverted (axe) bow. |
| `entry`, `bowFullness`, `flare` | Where the hull starts to narrow, how full the bow waterlines are, and how far the bow topsides spread. |
| `transomBeam`, `transomRake` | Width of the transom, and a raked (+) or reverse (−) transom. |
| `tumblehome` | Inward slope of the topsides near the sheer (explorer and classic looks). |
| `bootstripe`, `sprayRails` | Decorative lines. |

## 3. Write the deck plan

Create `src/data/deck-plans/t28.ts`, exporting `t28Plan: DeckPlanData`.

Coordinates are in metres in plan view:

- **x** runs along the yacht, with the stern negative and the bow positive. The hull spans roughly `-length/2 … +length/2`.
- **z** runs across the yacht, with port negative and starboard positive.
- `floorY` is the deck height above the waterline.

For each deck, from the bottom up:

1. Set the **outline**.
   - Use `{ kind: 'hull', inset: 0.25 }` for decks inside the hull. The outline follows the hull shape at that height.
   - Use `{ kind: 'slab', x0, x1, halfBeam, noseStart, aftRadius }` for superstructure decks.
2. Add **rooms** as `rect: [x0, x1, z0, z1]` or a `polygon`.
   - Set `clip: true` on rooms that meet the hull, so they are trimmed to the outline.
   - Rooms must not overlap. Shared edges become walls.
   - `kind` decides the furniture recipe (`salon`, `master`, `cabin`, `bath`, `galley`, `bridge`, `aft-deck`, `sun-deck`, …).
   - `glazing` decides the windows. `enclosed: false` marks open deck.
3. Add **doors** at a point on the shared edge between two rooms. For a door in the hull side, use `z: ±50` and give `sill` and `head`.
4. Add **exterior features** (pool, jacuzzi, sun pads, hardtop, tender, mast, helipad…).

Then list the **stairs**: `{ id, from, to, rect, ascent: '+x' | '-x' | '+z' | '-z', style }`. The `rect` is the footprint on the lower deck, and `ascent` is the direction of travel going up. List hull `openings` (garage, beach platform, balcony) if any. Finally set `highlightTour`, the room ids in the order of the short guided tour.

Register the plan in both registries:

```ts
// src/data/deck-plans/index.ts   (client, lazy)
t28: () => import('./t28').then((m) => m.t28Plan),

// src/data/deck-plans/all.ts     (server, static generation)
import { t28Plan } from './t28';
```

## 4. Validate

```bash
npm test
```

`tests/unit/layout.test.ts` runs automatically for every slug. It checks that:

- there are no validation errors: overlaps, rooms outside the hull, orphan doors, steep or narrow stairs
- the advertised deck and cabin counts match the plan
- every deck is connected by stairs
- every door connects walkable areas
- furniture stays inside its room
- spawn points are clear

`navigation.test.ts` checks that **every room is reachable on foot**.

When a test fails, the message names the room or door at fault. The usual fixes are:

| Symptom | Fix |
| --- | --- |
| `room-outside` | The room extends beyond the hull at that height. Add `clip: true` or move it inboard. |
| `door-orphan` | The door point is not on a shared edge. Move it onto the edge (within 5 cm). |
| Room unreachable | A door is missing, or furniture blocks a narrow room. Widen the room, move the door, or give the room a `furnish` override. |
| `stair-steep` | Make the stair rect longer in its `ascent` direction. |

The visual check is the deck plan page `/deck-plans/t28/`. It renders the compiled model as an architectural drawing, so problems are easy to spot there.

## 5. Optional extras

- **Gallery renders:** `npm run build && GALLERY_YACHTS=t28 npm run capture:gallery && npm run build`.
- **Charter itineraries** (`app/(site)/charter/page.tsx`) and the **craftsmanship** page refer to specific yachts. Add the new one where it fits.
- **Unit tests** that hard-code expectations (`recommend.test.ts`) may need updating if the new yacht changes the finder's rankings.

Nothing else is needed. The collection, detail page, sitemap, showroom, walkthrough, configurator, sailing, photo studio, comparison, finder and deck plans all pick the new yacht up from the registries.
