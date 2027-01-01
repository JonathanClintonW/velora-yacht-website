# Testing

| Layer | Tool | Command | Runs against |
| --- | --- | --- | --- |
| Types | TypeScript (strict, `noUncheckedIndexedAccess`) | `npm run typecheck` | Source |
| Lint | ESLint (Next.js core-web-vitals, TypeScript, React hooks) | `npm run lint` | Source |
| Unit | Vitest | `npm test` | Engine and stores in Node |
| End-to-end | Playwright + axe-core | `npm run test:e2e` | The built static site |

`npm run verify` runs typecheck, lint, unit tests and the production build in sequence.

## Unit tests (`tests/unit`)

The engine is plain TypeScript, so hull geometry, layout compilation, collision and navigation run directly in Node.

| File | Covers |
| --- | --- |
| `hullMask.test.ts` | Regression tests for sea water inside the yacht. For every yacht, every enclosed room the sea surface could reach (±0.5 m about the waterline) lies inside the hull section that the ocean shader masks out, with the shader's margin; the open sea beside, ahead of and astern of the hull is kept; the mask texture covers the hull and the reach of the waves. |
| `hull.test.ts` | For every hull: the sheer stays above the keel, the hull reaches its beam and closes at the stem, the waterline outline is counter-clockwise and narrows towards the bow, and inset outlines do not self-intersect. |
| `layout.test.ts` | For **all six yachts**: no validation errors, deck and cabin counts match the specs, stairs connect every deck, doors sit between walkable rooms, furniture stays inside rooms, spawns are clear. Yachts are distinct. |
| `collision.test.ts` | For all yachts: walls cannot be crossed, closed doors block and open doors let visitors through, stairs carry visitors between decks. |
| `navigation.test.ts` | For all yachts: **every room is reachable on foot** from the aft deck, and routes cross decks through stairs. |
| `deckPlan.test.ts` | Plan models match the compiled yacht (rooms, walls, doors, stairs, view boxes). |
| `walkthrough.test.ts` | Spawn and room tracking, keyboard movement at constant eye height, tap-to-navigate across decks, tour planning. |
| `configurator.test.ts` | Share codes round-trip every collection and the transom name. Tampered codes fall back to defaults. Name sanitising, undo/redo, applying and resetting collections, saved designs and per-yacht drafts. |
| `quality.test.ts` | The frame monitor downgrades after sustained slow frames, ignores brief spikes, and upgrades only after long headroom without flip-flopping. Tier budgets increase strictly. Device assessment is conservative. |
| `environment.test.ts` | 8 times of day and 6 locations. Gerstner waves are deterministic and bounded. Larger yachts move less than smaller ones. Procedural textures tile. |
| `forms.test.ts` | Inquiry validation: complete requests, missing and malformed fields, yacht and future date for viewings, charter guest counts, optional phone numbers. |
| `recommend.test.ts` | Finder ranking and caveats. |

Run a single file with `npx vitest run tests/unit/navigation.test.ts`.

> **Windows note:** run Vitest from PowerShell or cmd. Git Bash can change the drive-letter case of the working directory, and Vitest then reports "failed to find the current suite".

## End-to-end tests (`tests/e2e`)

```bash
npx playwright install chromium   # once
npm run build
npm run test:e2e
```

`playwright.config.ts` starts `scripts/serve-static.mjs` on port 4173. Set `E2E_BASE_URL` to test a deployed site instead. There are three projects:

- **desktop**: Chrome at 1440×900
- **mobile**: Pixel 7 emulation with touch, which runs the mobile and navigation specs
- **tablet**: an 820×1180 portrait touch viewport, which runs the navigation specs (layout and overflow checks)

WebGL uses the GPU when one is available. On machines without a GPU (most CI runners), Chromium falls back to SwiftShader. The 3D tests still pass, but slowly, and they are marked `test.slow()` where needed.

| Spec | Covers |
| --- | --- |
| `navigation.spec.ts` | Every page: HTTP 200, `<h1>`, title, no runtime errors, no horizontal overflow (desktop and phone). Client-side navigation through the header with no failed requests. 404 page, canonical URLs, meta descriptions, JSON-LD, skip link, sitemap and robots. |
| `accessibility.spec.ts` | axe-core WCAG 2.0/2.1/2.2 A and AA rules on 10 pages and an experience page. |
| `experience.spec.ts` | Showroom yacht switching that **does not leak GPU geometry or textures**; camera presets, dimensions and interior cut-away; runtime quality switching. Walkthrough keyboard movement, teleporting and guided tour start/stop. |
| `configurator.spec.ts` | Material changes update the share URL. Undo and redo. Transom name. The shared link reproduces the design in a fresh browser context. Saved designs appear on the Saved page. Invalid codes are rejected safely. |
| `commerce.spec.ts` | Error summary and field focus; demonstration-mode submission; charter date and guest rules; favourites; comparison limit of three; finder recommendations. |
| `fallback.spec.ts` | `?nowebgl` fallback; deck plans without WebGL; switching to and from the lightweight experience; **WebGL context loss and recovery**. |
| `mobile.spec.ts` | Mobile menu; touch deck plans; touch joystick moves the visitor. |

### The diagnostics hook

The 3D checks read state through an opt-in hook. It is enabled by the `?debug` query parameter, or by `localStorage['velora:debug'] = '1'` (set by `enableDebug()` in `tests/e2e/helpers.ts`):

```ts
window.__VELORA__ = {
  info(),           // { geometries, textures, programs } live counts; calls and triangles averaged per frame over the last 60 frames
  state(),          // { slug, built, contextLost, tier, player: { x, z, deckId, room, yaw } | null }
  loseContext(),    // triggers WEBGL_lose_context
  setEnvironment(), // patch time, location, waves… (used by the gallery capture)
  capture(scale, type), // renders one frame and returns a data URL
  scene, camera, invalidate,
};
```

It is never installed for normal visitors, and it adds no work to the frame loop.

### Writing new tests

- Prefer roles and accessible names (`getByRole('radio', { name: 'Interior' })`). The interface is built to be addressable that way, and it keeps the tests honest about accessibility.
- Wait for 3D readiness with `waitForYacht(page, slug)`. Do not use fixed timeouts.
- Assert on `__VELORA__.state()` rather than on pixels. Screenshots vary between GPUs.

## Manual test checklist

These areas are hard to automate. Check them by hand before a release, on at least one real phone and one desktop browser other than Chrome:

- [ ] Pointer lock: click the view, look around, `Esc` releases
- [ ] Doors open with `E` and the visitor can pass; stairs feel natural in both directions
- [ ] Hotspots line up with features at every camera preset
- [ ] Time of day: all 8 presets, with night lights and underwater lights
- [ ] Sailing: speed and heading, wake shape, every camera mode
- [ ] Screenshot and photo captures download at the selected scale and format
- [ ] Printing the deck plans (`Ctrl+P`) gives clean pages
- [ ] Reduced motion (OS setting) disables smooth scroll, camera flights and head bob
