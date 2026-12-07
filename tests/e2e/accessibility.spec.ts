import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/?nowebgl', '/yachts/', '/yachts/g60/', '/deck-plans/g60/', '/compare/', '/finder/', '/contact/', '/story/', '/charter/', '/privacy/', '/credits/'];

test.describe('accessibility (WCAG 2.2 AA, automated subset)', () => {
  for (const path of PAGES) {
    test(`${path} has no detectable violations`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeVisible();
      // Let entrance transitions settle so colour contrast is measured on final styles.
      await page.waitForTimeout(800);
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        // The WebGL canvas is decorative (aria-hidden) and mirrored by accessible HTML.
        .exclude('canvas')
        .analyze();
      const summary = results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
      expect(summary).toEqual([]);
    });
  }

  test('3D applications expose accessible controls', async ({ page }) => {
    await page.goto('/showroom/?nowebgl');
    await expect(page.getByRole('radiogroup', { name: 'Choose a yacht' })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).exclude('canvas').analyze();
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });
});
