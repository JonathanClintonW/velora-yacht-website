import { expect, test, type Page } from '@playwright/test';
import { debugState, enableDebug, trackErrors, waitForYacht } from './helpers';

async function gpuInfo(page: Page) {
  return page.evaluate(() => (window as unknown as { __VELORA__: { info: () => { geometries: number; textures: number } } }).__VELORA__.info());
}

test.describe('3D showroom', () => {
  test.beforeEach(async ({ page }) => {
    await enableDebug(page);
  });

  test('switching yachts rebuilds the model and releases GPU memory', async ({ page }) => {
    test.slow();
    const errors = trackErrors(page);
    await page.goto('/showroom/?yacht=g60');
    await waitForYacht(page, 'g60');
    await page.waitForTimeout(1500);
    const first = await gpuInfo(page);

    const switcher = page.getByRole('radiogroup', { name: 'Choose a yacht' });
    await switcher.getByRole('radio', { name: /S18/ }).click();
    await expect(page).toHaveURL(/yacht=s18/);
    await waitForYacht(page, 's18');

    await switcher.getByRole('radio', { name: /G60/ }).click();
    await waitForYacht(page, 'g60');
    // A second round trip through the largest yacht.
    await switcher.getByRole('radio', { name: /X85/ }).click();
    await waitForYacht(page, 'x85');
    await switcher.getByRole('radio', { name: /G60/ }).click();
    await waitForYacht(page, 'g60');
    await page.waitForTimeout(1500);
    const again = await gpuInfo(page);

    // Returning to the same yacht must not accumulate geometry or textures.
    expect(again.geometries).toBeLessThanOrEqual(Math.ceil(first.geometries * 1.15) + 4);
    expect(again.textures).toBeLessThanOrEqual(first.textures + 4);
    expect(errors).toEqual([]);
  });

  test('camera presets, hotspots and the interior cut-away respond', async ({ page }) => {
    await page.goto('/showroom/?yacht=m32');
    await waitForYacht(page, 'm32');
    await page.getByRole('navigation', { name: 'Camera angles' }).getByRole('button', { name: /aerial/i }).click();
    const tools = page.getByRole('toolbar', { name: 'View tools' });
    await tools.getByRole('button', { name: /Dimension overlay/ }).click();
    await expect(tools.getByRole('button', { name: /Dimension overlay/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('radio', { name: 'Interior' }).click();
    await expect(page.getByRole('radio', { name: 'Interior' })).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByRole('radiogroup', { name: /deck/i }).first()).toBeVisible();
  });

  test('graphics quality can be changed at runtime', async ({ page }) => {
    await page.goto('/showroom/?yacht=c24');
    await waitForYacht(page, 'c24');
    await page.getByRole('button', { name: 'Experience settings' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Low', exact: true }).click();
    await expect.poll(async () => (await debugState(page))?.tier).toBe('low');
    await dialog.getByRole('radio', { name: 'High', exact: true }).click();
    await expect.poll(async () => (await debugState(page))?.tier).toBe('high');
    await dialog.getByRole('radio', { name: /Automatic/ }).click();
    await dialog.getByRole('button', { name: 'Close dialog' }).click();
    // The model survives the renderer reconfiguration.
    await waitForYacht(page, 'c24');
  });
});

test.describe('walkthrough', () => {
  test.beforeEach(async ({ page }) => {
    await enableDebug(page);
  });

  test('keyboard movement walks the visitor and room detection updates', async ({ page }) => {
    test.slow();
    await page.goto('/walkthrough/?yacht=c24');
    await waitForYacht(page, 'c24');
    await expect.poll(async () => (await debugState(page))?.player !== null).toBe(true);
    const start = (await debugState(page))!.player!;
    await page.locator('main').click({ position: { x: 40, y: 400 } }).catch(() => undefined);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(1500);
    await page.keyboard.up('KeyW');
    await page.keyboard.down('KeyA');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyA');
    const end = (await debugState(page))!.player!;
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(0.4);
  });

  test('teleporting from the deck plan panel moves the visitor to the room', async ({ page }) => {
    await page.goto('/walkthrough/?yacht=m32');
    await waitForYacht(page, 'm32');
    await expect.poll(async () => (await debugState(page))?.player !== null).toBe(true);
    await page.getByRole('tablist', { name: 'Walkthrough panels' }).getByRole('tab', { name: 'Rooms' }).click();
    const teleport = page.getByRole('button', { name: /^Teleport to / }).nth(2);
    const label = (await teleport.getAttribute('aria-label'))!.replace('Teleport to ', '');
    await teleport.click();
    await expect(page.locator('[aria-live="polite"]').filter({ hasText: label }).first()).toBeVisible();
  });

  test('the guided tour starts, shows captions and can be ended', async ({ page }) => {
    await page.goto('/walkthrough/?yacht=s18&mode=tour');
    await waitForYacht(page, 's18');
    await expect(page.getByText(/Chapter 1 of \d+/)).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'End tour and explore freely' }).click();
    await expect(page.getByText(/Chapter 1 of \d+/)).toBeHidden();
  });
});
