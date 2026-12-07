import { expect, test } from '@playwright/test';

test.describe('inquiry forms', () => {
  test('validation errors are summarised and linked to their fields', async ({ page }) => {
    await page.goto('/contact/');
    await page.getByRole('button', { name: 'Send request' }).click();
    const summary = page.getByRole('alert').filter({ hasText: 'Please correct' });
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();
    await expect(page.getByLabel(/Full name/)).toHaveAttribute('aria-invalid', 'true');
    await summary.getByRole('link').first().click();
    await expect(page.getByLabel(/Full name/)).toBeFocused();
  });

  test('a valid request is stored honestly in demonstration mode', async ({ page }) => {
    await page.goto('/contact/');
    await page.getByLabel(/Full name/).fill('Alex Morgan');
    await page.getByLabel(/^Email/).fill('alex@example.com');
    await page.getByLabel(/^Message/).fill('I would like to learn more about the explorer range.');
    await page.getByLabel(/I agree to be contacted/).check();
    await page.getByRole('button', { name: 'Send request' }).click();
    await expect(page.getByRole('heading', { name: 'Saved in demonstration mode' })).toBeVisible();
    await expect(page.getByText(/nothing has been sent/)).toBeVisible();
  });

  test('charter requests require dates and guests', async ({ page }) => {
    await page.goto('/charter/');
    await page.getByRole('link', { name: /charter/i }).filter({ has: page.locator('[href*="type=charter"]') }).or(page.locator('a[href*="type=charter"]')).first().click();
    await expect(page).toHaveURL(/type=charter/);
    await expect(page.getByRole('radio', { name: /Charter inquiry/ })).toBeChecked();
    await page.getByLabel(/Full name/).fill('Sam Lee');
    await page.getByRole('button', { name: 'Send request' }).click();
    const summary = page.getByRole('alert').filter({ hasText: 'Please correct' });
    await expect(summary).toBeVisible();
    await expect(page.getByLabel(/Charter start date/)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel(/^Guests/)).toHaveAttribute('aria-invalid', 'true');
  });
});

test.describe('favourites, comparison and recommendations', () => {
  test('favourites persist and are listed on the saved page', async ({ page }) => {
    await page.goto('/yachts/m32/');
    await page.getByRole('button', { name: 'Save VELORA M32 to favourites' }).first().click();
    await expect(page.getByRole('button', { name: 'Remove VELORA M32 from favourites' }).first()).toBeVisible();
    await page.goto('/saved/');
    await expect(page.getByRole('link', { name: 'View VELORA M32' })).toBeVisible();
  });

  test('comparison supports up to three yachts and keeps them in the URL', async ({ page }) => {
    await page.goto('/compare/?y=s18,g60');
    const table = page.getByRole('table', { name: 'Specification comparison' });
    await expect(table).toContainText('VELORA S18');
    await expect(table).toContainText('VELORA G60');
    await page.getByText('VELORA X85', { exact: true }).click();
    await expect(page).toHaveURL(/y=s18%2Cg60%2Cx85|y=s18,g60,x85/);
    await page.getByText('VELORA C24', { exact: true }).click();
    // Adding a fourth drops the oldest selection.
    await expect(table).not.toContainText('VELORA S18');
  });

  test('the yacht finder recommends a yacht', async ({ page }) => {
    await page.goto('/finder/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const top = page.getByRole('link', { name: /^Discover the VELORA/ }).first();
    await expect(top).toBeVisible();
    // Sixteen guests with a full crew rules out the smaller yachts.
    await page.getByLabel(/Guests aboard/).fill('16');
    await page.getByText('Full crew', { exact: true }).click();
    await expect(top).toHaveAccessibleName(/VELORA (G60|X85|E42)/);
  });
});
