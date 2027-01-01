/**
 * Lab measurement of Core Web Vitals for the standard (non-3D) pages, using
 * Chromium with CPU and network throttling via the DevTools protocol.
 *
 *   npm run build && npm run measure:vitals
 *
 * Reports per page: LCP, CLS, an INP proxy (the slowest event-timing entry
 * for a real click), FCP, total blocking time and transferred JavaScript.
 * Lab numbers are indicative only; field data (75th percentile of real
 * visits) is what the targets in PROMPT.md refer to.
 *
 * Options: VITALS_PROFILE=mobile|desktop (default mobile), VITALS_RUNS=3
 */
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const PORT = 4324;
const profile = process.env.VITALS_PROFILE === 'desktop' ? 'desktop' : 'mobile';
const runs = Number(process.env.VITALS_RUNS ?? 3);

// Clicks target a cheap, representative interaction on each page.
const PAGES = [
  { path: '/?nowebgl', click: 'header button[aria-label="Experience settings"]' },
  { path: '/yachts/', click: 'main button[aria-pressed]' },
  { path: '/yachts/g60/', click: 'main button[aria-pressed]' },
  { path: '/deck-plans/g60/', click: 'main [role="tab"]:nth-child(2)' },
  { path: '/compare/', click: 'main fieldset label:nth-child(3)' },
  { path: '/finder/', click: 'main fieldset label:nth-child(2)' },
  { path: '/contact/', click: 'main button[type="submit"]' },
];

const PROFILES = {
  // Comparable to Lighthouse's mobile defaults (slow 4G, 4× CPU slowdown).
  mobile: { device: devices['Pixel 7'], cpu: 4, network: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } },
  desktop: { device: { viewport: { width: 1350, height: 940 }, deviceScaleFactor: 1 }, cpu: 1, network: { latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (10 * 1024 * 1024) / 8 } },
};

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

async function measure(browser, page) {
  const p = PROFILES[profile];
  const context = await browser.newContext({ ...p.device });
  await context.addInitScript(() => {
    window.__vitals = { lcp: 0, cls: 0, inp: 0, longTasks: [] };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__vitals.lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.__vitals.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.interactionId) window.__vitals.inp = Math.max(window.__vitals.inp, e.duration);
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__vitals.longTasks.push([e.startTime, e.duration]);
    }).observe({ type: 'longtask', buffered: true });
  });
  const tab = await context.newPage();
  const cdp = await context.newCDPSession(tab);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...p.network });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
  await tab.goto(`http://127.0.0.1:${PORT}${page.path}`, { waitUntil: 'load' });
  await tab.waitForTimeout(3000);
  await tab.locator(page.click).first().click({ timeout: 10_000 }).catch(() => undefined);
  await tab.waitForTimeout(1000);
  const result = await tab.evaluate(() => {
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const tbt = window.__vitals.longTasks.filter(([start]) => start > fcp).reduce((s, [, d]) => s + Math.max(0, d - 50), 0);
    const js = performance
      .getEntriesByType('resource')
      .filter((r) => r.initiatorType === 'script' || r.name.endsWith('.js'))
      .reduce((s, r) => s + (r.transferSize || r.encodedBodySize || 0), 0);
    return { fcp, lcp: window.__vitals.lcp, cls: window.__vitals.cls, inp: window.__vitals.inp, tbt, js };
  });
  await context.close();
  return result;
}

const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

async function main() {
  await waitForServer();
  // CHROME_PATH runs an installed Chrome instead of Playwright's bundled Chromium.
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  const rows = [];
  for (const page of PAGES) {
    const samples = [];
    for (let i = 0; i < runs; i++) samples.push(await measure(browser, page));
    const pick = (k) => median(samples.map((s) => s[k]));
    rows.push({ path: page.path, fcp: pick('fcp'), lcp: pick('lcp'), cls: pick('cls'), inp: pick('inp'), tbt: pick('tbt'), js: pick('js') });
    console.error(`${page.path}: LCP ${pick('lcp').toFixed(0)} ms`);
  }
  await browser.close();
  const p = PROFILES[profile];
  console.log(`\nProfile: ${profile} (CPU ${p.cpu}× slowdown, ${(p.network.downloadThroughput * 8 / 1024 / 1024).toFixed(1)} Mbps, ${p.network.latency} ms RTT), median of ${runs} runs, headless Chromium.\n`);
  console.log('| Page | FCP (ms) | LCP (ms) | CLS | INP proxy (ms) | TBT (ms) | JS transferred (KB) |');
  console.log('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
  for (const r of rows) {
    console.log(`| \`${r.path}\` | ${r.fcp.toFixed(0)} | ${r.lcp.toFixed(0)} | ${r.cls.toFixed(3)} | ${r.inp.toFixed(0)} | ${r.tbt.toFixed(0)} | ${(r.js / 1024).toFixed(0)} |`);
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => server.kill());
