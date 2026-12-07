# Accessibility, lightweight mode and fallbacks

VELORA aims to meet **WCAG 2.2 AA**. Everything the 3D experiences show is also available without WebGL, without a mouse and without motion.

## Lightweight mode

The **Experience settings** dialog (the gear icon in the header) switches between the *Full 3D experience* and the *Lightweight experience*. The choice is stored in the browser.

In lightweight mode:

- the homepage replaces the live 3D stage with an SVG elevation drawn from the same hull model
- the 3D apps show a `LiteGate` with links to the deck plans and specifications, plus a **Load 3D view** button for a one-off visit
- deck plans, comparison, finder, forms, favourites and saved designs work exactly as in full mode, because they never needed WebGL

Lightweight mode is **suggested** automatically, but never forced, when the device assessment finds any of these:

- no WebGL 2
- a software renderer (SwiftShader, llvmpipe)
- the Save-Data header
- less than 2 GB of device memory

The suggestion is a small notice on the homepage with a button that loads the 3D experience anyway.

## No WebGL

`useWebGLSupport()` creates a probe WebGL 2 context once. When it fails, `ExperienceCanvas` renders `WebGLUnavailable`: a short explanation and links to the deck plans, the collection and the comparison. Nothing tries to render, so there are no console errors.

To test this, add `?nowebgl` to any URL.

## WebGL context loss

GPU resets and driver updates can destroy the rendering context. `ExperienceCanvas` prevents the default action of `webglcontextlost`, pauses the frame loop and shows a dialog with two choices:

- **Restore 3D view** remounts the canvas. The yacht, configuration, environment and walkthrough progress are restored from the stores.
- **Restore at low quality** does the same at the Low tier, for devices that ran out of memory.

The end-to-end suite forces a loss with `WEBGL_lose_context` and checks the recovery.

## Keyboard

| Where | Keys |
| --- | --- |
| Everywhere | Tab and Shift+Tab, Enter and Space. A visible focus ring is shown (including on choice chips whose native input is visually hidden). A skip link goes to the main content. |
| Showroom | `1`–`8` camera presets, `A` auto-rotate, `R` reset, `H` hotspots, `D` dimensions, `I` interior/exterior, `F` fullscreen |
| Walkthrough | `W A S D` or arrow keys to move, `Shift` to run, `E` to interact, mouse look after clicking (pointer lock; `Esc` releases it). The Rooms panel provides teleport and "walk there" buttons for each room. |
| Deck plans | `+`/`−` to zoom, arrow keys to pan, `0` to reset, and a room list as buttons |
| Configurator | `Ctrl+Z` / `Ctrl+Shift+Z` to undo and redo, swatches as radio groups |
| Photo studio | `W A S D Q E` to fly, `H` to hide the interface, `P` to capture |

Dialogs use the native `<dialog>` element: focus moves into the dialog and returns afterwards, `Esc` closes it and the background is inert.

## Screen readers

- The canvas is `aria-hidden`. Every 3D view has an HTML equivalent: specifications, room descriptions, the current room (`aria-live`), tour captions, hotspot content and deck plans with room lists.
- Choice controls are `radiogroup`s with labels. Toggles are switches. Sliders have value text.
- Forms label every field and mark required ones. On submission, errors are summarised in a focused alert whose links move focus to each invalid field (`aria-invalid` and `aria-describedby` are set on the field).
- Images and SVG elevations have text alternatives. Gallery images have descriptive `alt` text.

## Motion and comfort

- `prefers-reduced-motion` is respected, and the Motion setting can override it (Follow system / Reduce / Full). Reduced motion disables:
  - smooth scrolling
  - scroll-scrubbed camera flights (scenes cut instead)
  - auto-rotation and parallax
  - head bob in the walkthrough
- **Stable deck** (on by default) removes wave motion while walking aboard.
- Sound is off by default, synthesised locally and never autoplays.
- Captions for guided tours are on by default.

## Colour and layout

- Text colours are chosen for AA contrast on their backgrounds. Story panels over the live 3D scene have a solid navy backing so contrast holds whatever the sky looks like.
- Layouts reflow without horizontal scrolling. The end-to-end suite checks every page at phone (412 px), tablet (820 px) and desktop (1440 px) widths. Narrower screens (320 px) are supported by the same fluid layouts but are not covered by automated tests.
- Touch targets in the 3D interfaces are at least 36 px, and the joystick and look areas are large.

## Automated checks

`tests/e2e/accessibility.spec.ts` runs axe-core with the WCAG 2.0, 2.1 and 2.2 A/AA rule sets on the main pages and on an experience page. Automated tools catch only part of WCAG. The 3D experiences were also checked by hand with the keyboard. A full manual audit with screen readers (NVDA, VoiceOver) has not been done and is listed in [KNOWN-LIMITATIONS.md](KNOWN-LIMITATIONS.md).
