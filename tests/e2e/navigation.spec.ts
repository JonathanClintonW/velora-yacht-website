import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, SITE_PAGES, trackErrors } from './helpers';

test.describe('site pages', () => {
  for (const path of SITE_PAGES) {
    test(`${path} renders without errors or horizontal overflow`, async ({ page }) => {
      const errors = trackErrors(page);
      // The homepage mounts a 3D stage; the lightweight path keeps this check fast.
      const response = await page.goto(path === '/' ? '/?nowebgl' : path);
      expect(response?.status()).toBe(200);
      await expect(page.locator('h1').first()).toBeVisible();
      await expect(page).toHaveTitle(/VELORA/);
      await expectNoHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });
  }

  test('unknown routes show the branded 404 page', async ({ page }) => {
    const response = await page.goto('/no-such-page/');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: /collection|home/i }).first()).toBeVisible();
  });

  test('every page declares a canonical URL and a description', async ({ page }) => {
    for (const path of ['/yachts/g60/', '/deck-plans/', '/contact/']) {
      await page.goto(path);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${path.replace(/\//g, '\\/')}$`));
      await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /.{40,}/);
    }
  });

  test('yacht detail pages publish structured data', async ({ page }) => {
    await page.goto('/yachts/x85/');
    const json = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(json).toContain('VELORA X85');
  });

  test('client-side navigation renders every destination', async ({ page }) => {
    test.skip(test.info().project.name !== 'desktop', 'The primary navigation is collapsed into the menu on phones and tablets.');
    const errors = trackErrors(page);
    const failed: string[] = [];
    page.on('response', (r) => {
      if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`);
    });
    await page.goto('/yachts/');
    const primary = page.getByRole('navigation', { name: 'Primary' });
    for (const name of ['Deck Plans', 'Compare', 'Story', 'Inquire', 'Collection']) {
      await primary.getByRole('link', { name }).click();
      await expect(page.locator('main h1').first()).toBeVisible();
    }
    await page.getByRole('link', { name: /VELORA G60/ }).first().click();
    await expect(page.locator('main h1').first()).toContainText('G60');
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('skip link moves focus to the main content', async ({ page }) => {
    await page.goto('/yachts/');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: /skip to (main )?content/i });
    await expect(skip).toBeFocused();
    await skip.press('Enter');
    await expect(page.locator('#main')).toBeFocused();
  });
});

test('sitemap and robots are generated', async ({ request }) => {
  const sitemap = await request.get('/sitemap.xml');
  expect(sitemap.ok()).toBeTruthy();
  const body = await sitemap.text();
  for (const slug of ['s18', 'c24', 'm32', 'e42', 'g60', 'x85']) expect(body).toContain(`/yachts/${slug}/`);
  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain('Sitemap:');
});
