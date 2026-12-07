import { expect, type Page } from '@playwright/test';

/** Every statically generated page of the site. */
export const SITE_PAGES = [
  '/',
  '/yachts/',
  '/yachts/s18/',
  '/yachts/c24/',
  '/yachts/m32/',
  '/yachts/e42/',
  '/yachts/g60/',
  '/yachts/x85/',
  '/deck-plans/',
  '/deck-plans/g60/',
  '/compare/',
  '/finder/',
  '/saved/',
  '/story/',
  '/craftsmanship/',
  '/ownership/',
  '/charter/',
  '/contact/',
  '/privacy/',
  '/credits/',
] as const;

export const EXPERIENCE_PAGES = ['/showroom/', '/walkthrough/', '/configurator/', '/sailing/', '/photography/'] as const;

export interface DebugState {
  slug: string | null;
  built: boolean;
  contextLost: boolean;
  tier: string;
  player: { x: number; z: number; deckId: string; room: string | null; yaw: number } | null;
}

/** Enables the opt-in diagnostics hook before any page script runs. */
export async function enableDebug(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem('velora:debug', '1');
  });
}

export async function debugState(page: Page): Promise<DebugState | null> {
  return page.evaluate(() => {
    const hook = (window as unknown as { __VELORA__?: { state: () => unknown } }).__VELORA__;
    return hook ? (hook.state() as DebugState) : null;
  });
}

/** Waits until the given yacht has been generated and added to the scene. */
export async function waitForYacht(page: Page, slug: string, timeout = 120_000): Promise<void> {
  await expect
    .poll(async () => {
      const s = await debugState(page);
      return s ? `${s.slug}:${s.built}` : 'none';
    }, { timeout, intervals: [250, 500, 1000] })
    .toBe(`${slug}:true`);
}

/** Driver and headless-GPU messages that say nothing about the application. */
const IGNORED_CONSOLE = [/GPU stall due to ReadPixels/i, /Automatic fallback to software WebGL/i];

/**
 * Collects uncaught exceptions and console errors (including React hydration
 * errors and failed resource loads) raised by the page.
 */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (IGNORED_CONSOLE.some((re) => re.test(text))) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'page should not scroll horizontally').toBeLessThanOrEqual(1);
}
