import { expect, test } from '@playwright/test';
import { enableDebug, waitForYacht } from './helpers';

test.describe('configurator', () => {
  test.beforeEach(async ({ page }) => {
    await enableDebug(page);
  });

  test('material changes update the share URL, undo/redo and survive a reload', async ({ page }) => {
    await page.goto('/configurator/?yacht=e42');
    await waitForYacht(page, 'e42');
    await page.getByRole('tab', { name: 'exterior' }).click();
    const hull = page.getByRole('radiogroup', { name: 'Hull colour' });
    await hull.getByRole('radio', { name: 'Champagne' }).click();
    await expect(hull.getByRole('radio', { name: 'Champagne' })).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/[?&]c=v1\./);
    const shared = page.url();

    await page.getByRole('button', { name: /^Undo/ }).click();
    await expect(hull.getByRole('radio', { name: 'Champagne' })).toHaveAttribute('aria-checked', 'false');
    await page.getByRole('button', { name: /^Redo/ }).click();
    await expect(hull.getByRole('radio', { name: 'Champagne' })).toHaveAttribute('aria-checked', 'true');

    await page.getByLabel('Name on the transom').fill('AURORA');
    await expect(page).toHaveURL(/n=AURORA/);

    // A fresh visitor opening the shared link sees the same design.
    const other = await page.context().browser()!.newContext();
    const visitor = await other.newPage();
    await visitor.goto(shared);
    await visitor.getByRole('tab', { name: 'exterior' }).click();
    await expect(visitor.getByRole('radiogroup', { name: 'Hull colour' }).getByRole('radio', { name: 'Champagne' })).toHaveAttribute('aria-checked', 'true');
    await other.close();
  });

  test('designs can be saved locally and appear on the saved page', async ({ page }) => {
    await page.goto('/configurator/?yacht=s18');
    await waitForYacht(page, 's18');
    await page.getByRole('button', { name: /Midnight Luxury/ }).click();
    await page.getByRole('tab', { name: 'saved' }).click();
    await page.getByLabel('Design name').fill('Weekend spec');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Saved “Weekend spec” on this device.')).toBeVisible();
    await page.goto('/saved/');
    await expect(page.getByText('Weekend spec')).toBeVisible();
  });

  test('invalid share codes fall back to the default design', async ({ page }) => {
    await page.goto('/configurator/?yacht=c24&c=garbage!!&n=%3Cscript%3E');
    await waitForYacht(page, 'c24');
    await page.getByRole('tab', { name: 'exterior' }).click();
    await expect(page.getByLabel('Name on the transom')).not.toHaveValue(/[<>]/);
  });
});
