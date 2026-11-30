import { expect, test } from '@playwright/test';

// #303: one dark theme, whatever the OS is set to.
test.use({ colorScheme: 'light' });

test.beforeEach(async ({ page }) => {
  // Nothing here needs Scryfall; keep On-deck's prefetch off the network.
  await page.route('https://api.scryfall.com/**', (route) =>
    route.fulfill({ status: 404, json: { object: 'error' } }),
  );
});

test('the app is dark under a light OS setting', async ({ page }) => {
  await page.goto('/');
  // Started: the app is mounted.
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();

  const html = page.locator('html');
  await expect(html).toHaveClass('dark');
  await expect(html).toHaveCSS('color-scheme', 'dark');
  // zinc-900, the dark `--ui-bg` (and the manifest's #18181b).
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'oklch(0.21 0.006 285.885)',
  );
});
