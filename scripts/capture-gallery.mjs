/**
 * Renders the image gallery shown on each yacht's detail page.
 *
 *   npm run build && npm run capture:gallery && npm run build
 *
 * The script serves the static export, drives the photo studio in Chromium
 * through the opt-in diagnostics hook, captures the WebGL canvas (no HTML
 * interface in the frame), encodes two WebP sizes in the browser and writes
 * them to public/assets/gallery together with src/data/gallery-manifest.json.
 * Rebuild afterwards so the export includes the new images.
 *
 * Options (environment variables):
 *   GALLERY_YACHTS=s18,g60   capture a subset
 *   GALLERY_WIDTH=1600       large image width (small image is half)
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const outDir = join(root, 'public', 'assets', 'gallery');
const manifestPath = join(root, 'src', 'data', 'gallery-manifest.json');
const PORT = 4321;
const WIDTH = Number(process.env.GALLERY_WIDTH ?? 1600);
const HEIGHT = Math.round((WIDTH * 9) / 16);

const NAMES = { s18: 'VELORA S18', c24: 'VELORA C24', m32: 'VELORA M32', e42: 'VELORA E42', g60: 'VELORA G60', x85: 'VELORA X85' };
/** Exterior shots, rendered in the photo studio against real terrain and photographed skies. */
const SHOTS = [
  { id: 'hero', preset: 'Hero three-quarter', env: { time: 'golden-hour', location: 'mediterranean', waves: 0.3, wind: 0.3 }, caption: 'Three-quarter view at golden hour off the Amalfi Coast' },
  { id: 'aerial', preset: 'Aerial', env: { time: 'midday', location: 'tropical', waves: 0.3, wind: 0.3 }, caption: 'Aerial view of the decks at midday, Bora Bora lagoon' },
  { id: 'stern', preset: 'Stern', env: { time: 'sunset', location: 'open-ocean', waves: 0.25, wind: 0.25 }, caption: 'Stern and swim platform at sunset on the open sea' },
  { id: 'bow', preset: 'Bow', env: { time: 'midday', location: 'monaco', waves: 0.3, wind: 0.3 }, caption: 'Bow view at midday off Monaco' },
];

/** Interior shots, rendered from the walkthrough (each room's composed spawn view). */
const ROOMS = {
  s18: [['stateroom', 'Owner’s stateroom']],
  c24: [['salon', 'Main salon with panoramic glazing'], ['master', 'Owner’s stateroom']],
  m32: [['salon', 'Main salon'], ['owner', 'Owner’s suite']],
  e42: [['salon', 'Main salon'], ['owner', 'Owner’s suite']],
  g60: [['salon', 'Main salon with grand piano and bar'], ['owner', 'Owner’s apartment']],
  x85: [['salon', 'Main salon'], ['pres', 'Presidential suite']],
};
const INTERIOR_ENV = { time: 'midday', location: 'mediterranean', waves: 0.25, wind: 0.25 };

const requested = (process.env.GALLERY_YACHTS ?? Object.keys(NAMES).join(',')).split(',').map((s) => s.trim()).filter((s) => s in NAMES);

const server = spawn(process.execPath, [join(root, 'scripts', 'serve-static.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/`);
      if (res.ok) return;
    } catch {
      // not up yet
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Static server did not start. Run `npm run build` first.');
}

const gpuArgs = process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu'];

async function main() {
  await waitForServer();
  mkdirSync(outDir, { recursive: true });
  // CHROME_PATH runs an installed Chrome instead of Playwright's bundled Chromium.
  const browser = await chromium.launch({ args: gpuArgs, executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    localStorage.setItem('velora:debug', '1');
    localStorage.setItem('velora:settings', JSON.stringify({ state: { experience: 'full', quality: 'ultra', activeTier: 'ultra' }, version: 1 }));
  });
  const page = await context.newPage();
  let manifest = {};
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    manifest = {};
  }

  for (const slug of requested) {
    console.log(`Rendering ${NAMES[slug]}…`);
    await page.goto(`http://127.0.0.1:${PORT}/photography/?yacht=${slug}`);
    await page.waitForFunction((s) => {
      const hook = window.__VELORA__;
      if (!hook) return false;
      const st = hook.state();
      return st.slug === s && st.built;
    }, slug, { timeout: 180_000 });
    const images = [];
    const capture = async (i, shot) => {
      const scale = WIDTH / 1280;
      const encoded = await page.evaluate(
        async ({ scale, width, height }) => {
          const url = await window.__VELORA__.capture(scale, 'image/png');
          const img = new Image();
          img.src = url;
          await img.decode();
          const encode = (w, h) => {
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const ctx = c.getContext('2d');
            // Cover-crop to 16:9.
            const s = Math.max(w / img.width, h / img.height);
            const dw = img.width * s;
            const dh = img.height * s;
            ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
            return c.toDataURL('image/webp', 0.84);
          };
          return { large: encode(width, height), small: encode(Math.round(width / 2), Math.round(height / 2)) };
        },
        { scale, width: WIDTH, height: HEIGHT },
      );
      const base = `${slug}-${i + 1}`;
      writeFileSync(join(outDir, `${base}.webp`), Buffer.from(encoded.large.split(',')[1], 'base64'));
      writeFileSync(join(outDir, `${base}-sm.webp`), Buffer.from(encoded.small.split(',')[1], 'base64'));
      images.push({
        id: shot.id,
        kind: shot.kind,
        src: `/assets/gallery/${base}.webp`,
        srcSmall: `/assets/gallery/${base}-sm.webp`,
        width: WIDTH,
        height: HEIGHT,
        alt: `${NAMES[slug]} — ${shot.caption.charAt(0).toLowerCase()}${shot.caption.slice(1)}. Real-time render.`,
        caption: shot.caption,
      });
      console.log(`  ✓ ${base}.webp (${shot.id})`);
    };
    for (const shot of SHOTS) {
      await page.evaluate((env) => window.__VELORA__.setEnvironment(env), shot.env);
      await page.getByRole('navigation', { name: 'Camera presets' }).getByRole('button', { name: shot.preset }).click();
      // Camera transition, texture loads and environment map refresh.
      await page.waitForTimeout(4500);
      await capture(images.length, { ...shot, kind: 'exterior' });
    }
    for (const [room, caption] of ROOMS[slug]) {
      await page.goto(`http://127.0.0.1:${PORT}/walkthrough/?yacht=${slug}&room=${room}`);
      await page.waitForFunction(() => {
        const hook = window.__VELORA__;
        if (!hook) return false;
        const st = hook.state();
        return st.built && st.player !== null;
      }, null, { timeout: 180_000 });
      await page.evaluate((env) => window.__VELORA__.setEnvironment(env), INTERIOR_ENV);
      // Interior build, furniture models streaming in and the probe settling.
      await page.waitForTimeout(6000);
      await capture(images.length, { id: room, kind: 'interior', caption });
    }
    manifest[slug] = images;
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  await browser.close();
  console.log(`Gallery manifest written. Run \`npm run build\` to include the images in the export.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(stop);
