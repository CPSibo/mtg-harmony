import { expect, test, type Page } from '@playwright/test';
import { searchText } from './scryfall';

// #307: the palette's own combobox. Its ARIA state follows the keyboard, and
// the keyboard alone reaches the board through it.

const IMAGE_URL = 'https://cards.scryfall.io/border_crop/front/keys.jpg';
const card = {
  object: 'card',
  id: 'e2e-keys-card',
  name: 'Keyboard Test Ooze',
  mana_cost: '{1}{G}',
  type_line: 'Creature — Ooze',
  scryfall_uri: 'https://scryfall.com/card/e2e/3/keyboard-test-ooze',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL, normal: IMAGE_URL, small: IMAGE_URL },
};
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/random') return route.fulfill({ json: card });
    if (url.pathname === '/cards/search' && searchText(url))
      return route.fulfill({ json: { object: 'list', data: [card] } });
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  await page.goto('/');
  // The app mounts after the page loads: keys sent before then are lost.
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
});

const palette = (page: Page) =>
  page.getByRole('combobox', { name: 'Search commands' });

/** The option the combobox names as active. */
async function activeOption(page: Page, box = palette(page)) {
  const id = await box.getAttribute('aria-activedescendant');
  expect(id).toBeTruthy();
  return page.locator(`[id="${id}"]`);
}

test('the active option follows the arrow keys', async ({ page }) => {
  await page.keyboard.press('/');
  const box = palette(page);
  await expect(box).toBeFocused();
  await expect(box).toHaveAttribute('aria-expanded', 'true');
  const options = page.getByRole('listbox').getByRole('option');
  await expect(options.first()).toBeVisible();

  const first = options.nth(0);
  await expect(box).toHaveAttribute(
    'aria-activedescendant',
    (await first.getAttribute('id'))!,
  );
  await expect(first).toHaveAttribute('aria-selected', 'true');

  await box.press('ArrowDown');
  const second = options.nth(1);
  await expect(box).toHaveAttribute(
    'aria-activedescendant',
    (await second.getAttribute('id'))!,
  );
  await expect(second).toHaveAttribute('aria-selected', 'true');
  await expect(first).toHaveAttribute('aria-selected', 'false');
  await expect(page.locator('[role=option][aria-selected=true]')).toHaveCount(
    1,
  );

  await box.press('ArrowUp');
  await expect(first).toHaveAttribute('aria-selected', 'true');

  // Typing makes the best match active.
  await box.pressSequentially('add car');
  await expect(await activeOption(page)).toHaveAccessibleName(/^Add card/);

  // Escape clears the box first, then closes the palette.
  await box.press('Escape');
  await expect(box).toHaveValue('');
  await expect(box).toBeVisible();
  await box.press('Escape');
  await expect(box).toBeHidden();
});

test('a card is cast from Add Card with the keyboard alone', async ({
  page,
}) => {
  await page.keyboard.press('/');
  await palette(page).pressSequentially('add card');
  await expect(await activeOption(page)).toHaveAccessibleName(/^Add card/);
  await page.keyboard.press('Enter');

  const addCard = page.getByRole('dialog', { name: 'Add card' });
  const search = addCard.getByRole('combobox', { name: 'Search cards' });
  await expect(search).toBeFocused();
  await search.pressSequentially('ooze');
  const result = addCard.getByRole('option', { name: card.name });
  await expect(result).toBeVisible();
  await expect(search).toHaveAttribute(
    'aria-activedescendant',
    (await result.getAttribute('id'))!,
  );
  await page.keyboard.press('Enter');

  await expect(addCard).toBeHidden();
  await expect(
    page.locator('.board-card').getByRole('img', { name: card.name }),
  ).toBeVisible();
});

test("a command's choices open as a page of their own", async ({ page }) => {
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Cast to board' }).click();
  const stacks = page.locator('.board-card-stack');
  await expect(stacks).toHaveCount(1);

  await page.keyboard.press('/');
  await palette(page).pressSequentially('select all');
  await page.keyboard.press('Enter');
  await expect(page.locator('.board-card-stack.selected')).toHaveCount(1);

  await page.keyboard.press('/');
  const box = palette(page);
  await box.pressSequentially('copy');
  await expect(await activeOption(page)).toHaveAccessibleName(/^Copy/);
  await box.press('Enter');
  await expect(box).toHaveValue('');
  await expect(page.getByRole('option')).toHaveCount(3);
  await expect(await activeOption(page)).toHaveAccessibleName(
    'Copy: card only',
  );

  // Escape backs out to the whole list, then the choices open again.
  await box.press('Escape');
  await expect(
    page.getByRole('option', { name: 'Show card details' }),
  ).toBeVisible();
  await box.pressSequentially('copy');
  await box.press('Enter');
  await box.press('Enter');

  await expect(stacks).toHaveCount(2);
});
