import { expect, test, type Page } from '@playwright/test';

const IMAGE_URL = 'https://cards.scryfall.io/border_crop/front/tab-card.jpg';

const card = {
  object: 'card',
  id: 'e2e-tab-card',
  name: 'Second Tab Sprite',
  mana_cost: '{U}',
  type_line: 'Creature — Faerie',
  power: '1',
  toughness: '1',
  scryfall_uri: 'https://scryfall.com/card/e2e/2/second-tab-sprite',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL, normal: IMAGE_URL, small: IMAGE_URL },
};

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

async function mockScryfall(page: Page) {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/random') return route.fulfill({ json: card });
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
}

async function castCard(page: Page) {
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Cast to board' }).click();
}

const boardCards = (page: Page) =>
  page.locator('.board-card').getByRole('img', { name: card.name });

const openElsewhere = (page: Page) =>
  page.getByRole('alertdialog', { name: /open in another tab/i });

// #285: a second tab used to save its copy of the game over the first's.
test('a newer tab takes the game over, and the older one can take it back', async ({
  context,
}) => {
  const older = await context.newPage();
  await mockScryfall(older);
  await older.goto('/');
  await castCard(older);
  await expect(boardCards(older)).toHaveCount(1);

  // The newer tab gets the older tab's game, including its unsaved cast.
  const newer = await context.newPage();
  await mockScryfall(newer);
  await newer.goto('/');
  await expect(openElsewhere(older)).toBeVisible();
  await expect(boardCards(newer)).toHaveCount(1);
  await castCard(newer);
  await expect(boardCards(newer)).toHaveCount(2);

  // Use here moves the game back, with the newer tab's cast in it.
  await openElsewhere(older).getByRole('button', { name: 'Use here' }).click();
  await expect(openElsewhere(newer)).toBeVisible();
  await expect(boardCards(older)).toHaveCount(2);

  // Nothing the covered tab does is saved over it.
  await older.reload();
  await expect(boardCards(older)).toHaveCount(2);
  await older.getByRole('button', { name: 'Open menu' }).click();
  await older.getByRole('menuitem', { name: 'Event log' }).click();
  await expect(
    older
      .getByRole('dialog', { name: 'Event log' })
      .getByRole('list', { name: 'Events' })
      .getByText(`Cast ${card.name}`, { exact: false }),
  ).toHaveCount(2);
});
