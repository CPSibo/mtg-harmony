import { expect, test } from '@playwright/test';

// #306: menus are our own, on the Popover API. A keyboard-only pass through
// the app menu, as the ARIA menu pattern has it.

test.beforeEach(async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) =>
    route.fulfill({ status: 404, json: { object: 'error' } }),
  );
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
});

test('the app menu works from the keyboard alone', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Open menu' });
  const menu = page.getByRole('menu');
  const item = (name: string) =>
    page.getByRole('menuitem', { name, exact: true });

  // Enter opens it, on its first item.
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(item('Settings')).toBeFocused();

  // The arrow keys move, across its groups and around.
  await page.keyboard.press('ArrowDown');
  await expect(item('Event log')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(item('Feedback')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(item('Settings')).toBeFocused();
  await page.keyboard.press('End');
  await expect(item('Feedback')).toBeFocused();

  // Typeahead: a letter moves to the next item starting with it.
  await page.keyboard.press('n');
  await expect(item('New game')).toBeFocused();
  // Its shortcuts don't fire: n-… opened nothing else.
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Escape closes it, back to the trigger.
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  // Space opens it too; Enter selects.
  await page.keyboard.press(' ');
  await expect(item('Settings')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu).toBeHidden();
  const log = page.getByRole('dialog', { name: 'Event log' });
  await expect(log).toBeVisible();

  // The window gives focus back to the trigger when it closes.
  await page.keyboard.press('Escape');
  await expect(log).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('in a short viewport a menu stays inside it, its height capped', async ({
  page,
}) => {
  // Short enough that the app menu can't fit below its button.
  await page.setViewportSize({ width: 800, height: 300 });
  await page.getByRole('button', { name: 'Open menu' }).click();
  const box = (await page.getByRole('menu').boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(300);
  expect(box.x + box.width).toBeLessThanOrEqual(800);
  // Its height is capped: the rest scrolls.
  await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();
});

test('a click outside closes it, and a second click on its trigger too', async ({
  page,
}) => {
  const trigger = page.getByRole('button', { name: 'Open menu' });
  await trigger.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await trigger.click();
  await expect(page.getByRole('menu')).toBeHidden();

  await trigger.click();
  await page.mouse.click(700, 500);
  await expect(page.getByRole('menu')).toBeHidden();
});

test('zooming the board with the wheel closes the board menu', async ({
  page,
}) => {
  await page.mouse.click(600, 400, { button: 'right' });
  await expect(page.getByRole('menu')).toBeVisible();
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, -200);
  await expect(page.getByRole('menu')).toBeHidden();
});
