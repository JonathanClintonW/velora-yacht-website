import { expect, test } from '@playwright/test';
import { enableDebug, waitForYacht } from './helpers';

test.describe('lightweight fallback', () => {
  test('showroom without WebGL offers specifications and deck plans', async ({ page }) => {
    await page.goto('/showroom/?nowebgl&yacht=e42');
    await expect(page.getByText('3D view unavailable on this device')).toBeVisible();
    await page.getByRole('link', { name: 'Deck plans' }).first().click();
    await expect(page).toHaveURL(/\/deck-plans\//);
  });

  test('deck plans work entirely without WebGL', async ({ page }) => {
    await page.goto('/deck-plans/g60/');
    const decks = page.getByRole('tablist', { name: /VELORA G60 decks/ });
    await expect(decks).toBeVisible();
    const tabs = decks.getByRole('tab');
    expect(await tabs.count()).toBeGreaterThanOrEqual(3);
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('button', { name: 'Zoom in' }).click();
    await page.getByRole('button', { name: 'Reset view' }).click();
    const rooms = page.getByRole('list', { name: /^Rooms on the/ }).getByRole('button');
    await rooms.first().click();
    await expect(page.getByRole('link', { name: /walk|teleport|explore/i }).first()).toBeVisible();
  });

  test('visitors can switch to the lightweight experience and back', async ({ page }) => {
    await page.goto('/yachts/');
    await page.getByRole('button', { name: 'Experience settings' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Lightweight experience' }).click();
    await dialog.getByRole('button', { name: /close|done/i }).first().click();
    await page.goto('/walkthrough/');
    await expect(page.getByRole('button', { name: /load (the )?3d/i })).toBeVisible();
    await page.evaluate(() => window.localStorage.removeItem('velora:settings'));
  });
});

test.describe('WebGL context loss', () => {
  test('the showroom recovers after the context is lost', async ({ page }) => {
    await enableDebug(page);
    await page.goto('/showroom/?yacht=s18');
    await waitForYacht(page, 's18');
    await page.evaluate(() => (window as unknown as { __VELORA__: { loseContext: () => void } }).__VELORA__.loseContext());
    const overlay = page.getByRole('alertdialog');
    await expect(overlay).toContainText('The 3D view was interrupted');
    await overlay.getByRole('button', { name: 'Restore 3D view' }).click();
    await expect(overlay).toBeHidden();
    await waitForYacht(page, 's18');
  });
});
