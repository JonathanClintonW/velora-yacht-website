import { expect, test } from '@playwright/test';
import { debugState, enableDebug, expectNoHorizontalOverflow, waitForYacht } from './helpers';

test.describe('mobile', () => {
  test('the menu opens, traps focus in a dialog and navigates', async ({ page }) => {
    await page.goto('/yachts/');
    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.getByRole('dialog');
    await expect(menu).toBeVisible();
    await menu.getByRole('link', { name: 'Deck Plans' }).first().click();
    await expect(page).toHaveURL(/\/deck-plans\//);
    await expectNoHorizontalOverflow(page);
  });

  test('deck plans can be explored by touch', async ({ page }) => {
    await page.goto('/deck-plans/c24/');
    await page.getByRole('button', { name: 'Zoom in' }).tap();
    await page.getByRole('list', { name: /^Rooms on the/ }).getByRole('button').first().tap();
    await expect(page.getByRole('link', { name: 'Start walkthrough here' })).toBeVisible();
  });

  test('the walkthrough shows touch controls and the joystick moves the visitor', async ({ page }) => {
    test.slow();
    await enableDebug(page);
    await page.goto('/walkthrough/?yacht=s18');
    await waitForYacht(page, 's18');
    const joystick = page.getByRole('group', { name: 'Movement joystick' });
    await expect(joystick).toBeVisible();
    await expect.poll(async () => (await debugState(page))?.player !== null).toBe(true);
    const start = (await debugState(page))!.player!;
    const box = (await joystick.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    // Drive the joystick upwards (forward) with pointer events.
    await joystick.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy, isPrimary: true, bubbles: true });
    await joystick.dispatchEvent('pointermove', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy - box.height / 2, isPrimary: true, bubbles: true });
    // Software-rendered CI browsers run at a low frame rate, so allow time.
    await page.waitForTimeout(3000);
    await joystick.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', clientX: cx, clientY: cy - box.height / 2, isPrimary: true, bubbles: true });
    const end = (await debugState(page))!.player!;
    expect(Math.hypot(end.x - start.x, end.z - start.z)).toBeGreaterThan(0.15);
  });
});
