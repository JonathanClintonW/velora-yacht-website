/**
 * Measures build time, draw calls, triangles, GPU resources and frame times
 * for every yacht at every quality tier, in the showroom (exterior) and the
 * walkthrough (interior). Prints a Markdown table.
 *
 *   npm run build && node scripts/measure-performance.mjs
 *
 * Options (environment variables):
 *   PERF_YACHTS=s18,x85    subset of yachts
 *   PERF_TIERS=low,ultra   subset of tiers
 *   PERF_HEADED=1          run a visible browser (more realistic frame pacing)
 *   PERF_UNCAPPED=1        disable vsync and the frame-rate limit, so frame times show
 *                          the real rendering cost on GPUs that hit the display cap
 *
 * Results depend on the GPU, driver, browser and display; the script prints
 * the WebGL renderer string so measurements can be compared fairly.
 */
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = 4323;
const yachts = (process.env.PERF_YACHTS ?? 's18,c24,m32,e42,g60,x85').split(',');
const tiers = (process.env.PERF_TIERS ?? 'low,medium,high,ultra').split(',');

const server = spawn(process.execPath, [join(root, 'scripts', 'serve-static.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
process.on('exit', () => server.kill());

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/`)).ok) return;
    } catch {
      // starting
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Static server did not start. Run `npm run build` first.');
}

const gpuArgs = [
  ...(process.platform === 'win32' ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist', '--enable-gpu']),
  ...(process.env.PERF_UNCAPPED ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
];

async function sampleFrames(page, ms) {
  return page.evaluate(
    (duration) =>
      new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        const start = last;
        const tick = (now) => {
          deltas.push(now - last);
          last = now;
          if (now - start < duration) requestAnimationFrame(tick);
          else {
            deltas.sort((a, b) => a - b);
            const mean = deltas.reduce((s, d) => s + d, 0) / deltas.length;
            resolve({ mean, p95: deltas[Math.floor(deltas.length * 0.95)] ?? mean });
          }
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );
}

async function measure(browser, tier, slug, mode) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript((t) => {
    localStorage.setItem('velora:debug', '1');
    localStorage.setItem('velora:settings', JSON.stringify({ state: { experience: 'full', quality: t, activeTier: t }, version: 1 }));
  }, tier);
  const page = await context.newPage();
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/${mode}/?yacht=${slug}`);
  await page.waitForFunction((s) => {
    const st = window.__VELORA__?.state();
    return st && st.slug === s && st.built && (location.pathname.startsWith('/walkthrough') ? st.player !== null : true);
  }, slug, { timeout: 180_000 });
  const buildMs = Date.now() - t0;
  await page.waitForTimeout(2500);
  const frames = await sampleFrames(page, 3000);
  const info = await page.evaluate(() => window.__VELORA__.info());
  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  await context.close();
  return { buildMs, ...frames, ...info, renderer };
}

async function main() {
  await waitForServer();
  // CHROME_PATH runs an installed Chrome instead of Playwright's bundled Chromium.
  const browser = await chromium.launch({ headless: !process.env.PERF_HEADED, args: gpuArgs, executablePath: process.env.CHROME_PATH || undefined });
  const rows = [];
  let renderer = '';
  for (const mode of ['showroom', 'walkthrough']) {
    for (const tier of tiers) {
      for (const slug of yachts) {
        const r = await measure(browser, tier, slug, mode);
        renderer = r.renderer;
        rows.push({ mode, tier, slug, ...r });
        console.error(`${mode} ${tier} ${slug}: ${r.mean.toFixed(1)} ms/frame, ${r.calls} calls`);
      }
    }
  }
  await browser.close();
  console.log(`\nRenderer: ${renderer}\nViewport 1440×900 at DPR 1, ${process.env.PERF_HEADED ? 'headed' : 'headless'} Chromium.\n`);
  console.log('| View | Tier | Yacht | Ready (s) | Frame mean (ms) | Frame p95 (ms) | Draw calls | Triangles | Geometries | Textures | Programs |');
  console.log('| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of rows) {
    console.log(
      `| ${r.mode} | ${r.tier} | ${r.slug.toUpperCase()} | ${(r.buildMs / 1000).toFixed(1)} | ${r.mean.toFixed(1)} | ${r.p95.toFixed(1)} | ${r.calls} | ${(r.triangles / 1000).toFixed(0)}k | ${r.geometries} | ${r.textures} | ${r.programs} |`,
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
