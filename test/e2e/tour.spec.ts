import { expect, test, type Page } from '@playwright/test';

// #110: a first visit opens an intro offering a short tour. The tour casts a
// demo card and takes it away again, leaving no trace.

// A first visit: nothing saved, not even the seen flag the config seeds.
test.use({ storageState: { cookies: [], origins: [] } });

const DEMO = 'Jeskai Student';

const card = (name: string, id: string) => ({
  object: 'card',
  id,
  name,
  layout: 'normal',
  type_line: 'Creature — Human Monk',
  scryfall_uri: `https://scryfall.com/card/e2e/1/${id}`,
  image_status: 'highres_scan',
  image_uris: {
    border_crop: `https://cards.scryfall.io/border_crop/front/${id}.jpg`,
  },
});

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

async function mockScryfall(page: Page) {
  const random: string[] = [];
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/ktk/14')
      return route.fulfill({ json: card(DEMO, 'demo') });
    if (url.pathname === '/cards/random') {
      random.push(url.href);
      return route.fulfill({ json: card('Random Card', 'random') });
    }
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  return random;
}

const intro = (page: Page) =>
  page.getByRole('dialog', { name: 'Welcome to MTG Harmony' });
const bubble = (page: Page) => page.getByRole('dialog', { name: 'Tour' });
const boardCards = (page: Page) => page.locator('.board-card').getByRole('img');

test('the intro opens on a first visit, and Skip keeps it closed', async ({
  page,
}) => {
  await mockScryfall(page);
  await page.goto('/');

  await expect(intro(page)).toBeVisible();
  await intro(page).getByRole('button', { name: 'Skip' }).click();
  await expect(intro(page)).toBeHidden();

  // Saves are debounced: let them land before reloading.
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(intro(page)).toBeHidden();
});

test('the tour walks through On-deck, the board, the card and the menu, then cleans up', async ({
  page,
}) => {
  const random = await mockScryfall(page);
  await page.goto('/');
  await intro(page).getByRole('button', { name: 'Take the tour' }).click();

  // On-deck, showing the demo card.
  await expect(bubble(page)).toContainText('On-deck');
  await expect(bubble(page)).toContainText('1 / 4');
  const panel = page.getByRole('dialog', { name: 'On-deck' });
  await expect(panel.getByRole('img', { name: DEMO })).toBeVisible();

  // The board, with the demo card cast onto it.
  await bubble(page).getByRole('button', { name: 'Next' }).click();
  await expect(bubble(page)).toContainText('2 / 4');
  await expect(boardCards(page)).toHaveCount(1);
  await expect(boardCards(page)).toHaveAccessibleName(DEMO);

  // The card.
  await bubble(page).getByRole('button', { name: 'Next' }).click();
  await expect(bubble(page)).toContainText('3 / 4');

  // The menu, open behind the tour.
  await bubble(page).getByRole('button', { name: 'Next' }).click();
  await expect(bubble(page)).toContainText('4 / 4');
  await expect(page.getByRole('menuitem', { name: 'Tour' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Settings' })).toBeVisible();

  await bubble(page).getByRole('button', { name: 'Done' }).click();
  await expect(bubble(page)).toBeHidden();
  await expect(page.getByRole('menu')).toBeHidden();

  // No trace: no card on the board, nothing in On-deck or the log, no undo,
  // and no random card fetched to replace the demo.
  await expect(boardCards(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Undo/ })).toBeDisabled();
  expect(random).toEqual([]);
  await page.getByRole('button', { name: 'On-deck' }).click();
  await expect(panel.getByText('Tap to fetch next card')).toBeVisible();

  // Seen: the intro stays closed after a reload.
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(intro(page)).toBeHidden();
  await expect(boardCards(page)).toHaveCount(0);
});

test('Escape skips the tour, and the menu starts it again', async ({
  page,
}) => {
  await mockScryfall(page);
  await page.goto('/');
  await intro(page).getByRole('button', { name: 'Take the tour' }).click();
  await bubble(page).getByRole('button', { name: 'Next' }).click();
  await expect(boardCards(page)).toHaveCount(1);

  await page.keyboard.press('Escape');
  await expect(bubble(page)).toBeHidden();
  await expect(boardCards(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Tour' }).click();
  await expect(bubble(page)).toContainText('1 / 4');
});
