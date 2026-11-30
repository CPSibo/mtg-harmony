import { expect, test, type Page } from '@playwright/test';

// #110: a first visit opens an intro offering a short tour. The tour casts
// two demo cards, attaches one to the other, and takes them away again,
// leaving no trace.

// A first visit: nothing saved, not even the seen flag the config seeds.
test.use({ storageState: { cookies: [], origins: [] } });

const DEMO = 'Jeskai Student';
const SWORD = 'Excalibur, Sword of Eden';

const card = (
  name: string,
  id: string,
  typeLine = 'Creature — Human Monk',
) => ({
  object: 'card',
  id,
  name,
  layout: 'normal',
  type_line: typeLine,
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
    if (url.pathname === '/cards/acr/169')
      return route.fulfill({
        json: card(SWORD, 'sword', 'Legendary Artifact — Equipment'),
      });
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
const stacks = (page: Page) => page.locator('[data-stack-id]');
const next = (page: Page) =>
  bubble(page).getByRole('button', { name: 'Next' }).click();

/** Presses the middle of what the tour highlights, through the overlay. */
async function pressThrough(page: Page, target: ReturnType<Page['locator']>) {
  // The overlay measures its targets each frame: wait for the press target.
  await expect(page.locator('.press-target')).toHaveCount(1);
  const box = (await target.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

test('the intro opens on a first visit, and Skip keeps it closed', async ({
  page,
}) => {
  await mockScryfall(page);
  await page.goto('/');

  await expect(intro(page)).toBeVisible();
  await expect(
    intro(page).getByRole('button', { name: 'Take the tour' }),
  ).toBeFocused();
  await intro(page).getByRole('button', { name: 'Skip' }).click();
  await expect(intro(page)).toBeHidden();

  // Saves are debounced: let them land before reloading.
  await page.waitForTimeout(400);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
  await expect(intro(page)).toBeHidden();
});

test('the tour walks through On-deck, the board, a card, attaching and the menu, then cleans up', async ({
  page,
}) => {
  const random = await mockScryfall(page);
  await page.goto('/');
  await intro(page).getByRole('button', { name: 'Take the tour' }).click();

  // The On-deck button, highlighted: pressing it moves on, as Next does.
  await expect(bubble(page)).toContainText('1 / 9');
  await pressThrough(page, page.locator('[data-tour="on-deck-button"]'));

  // On-deck, showing the demo card.
  await expect(bubble(page)).toContainText('2 / 9');
  const panel = page.getByRole('dialog', { name: 'On-deck' });
  await expect(panel.getByRole('img', { name: DEMO })).toBeVisible();

  // The board, with the demo card cast onto it: try panning and zooming.
  await next(page);
  await expect(bubble(page)).toContainText('3 / 9');
  await expect(boardCards(page)).toHaveCount(1);
  await expect(boardCards(page)).toHaveAccessibleName(DEMO);
  const tried = bubble(page).getByRole('list', { name: 'Tried' });
  await page.mouse.move(60, 200);
  await page.mouse.down();
  await page.mouse.move(160, 260, { steps: 5 });
  await page.mouse.up();
  await expect(
    tried.getByRole('listitem').filter({ hasText: 'Pan' }),
  ).toContainText('done');
  await page.mouse.wheel(0, -200);
  await expect(
    tried.getByRole('listitem').filter({ hasText: 'Zoom' }),
  ).toContainText('done');

  // A second card, its buttons showing.
  await next(page);
  await expect(bubble(page)).toContainText('4 / 9');
  await expect(stacks(page)).toHaveCount(2);
  const sword = page.locator('.board-card').getByRole('img', { name: SWORD });
  await expect(sword).toBeVisible();

  // Card details, highlighted: pressing it opens them.
  await next(page);
  await expect(bubble(page)).toContainText('5 / 9');
  await pressThrough(
    page,
    page
      .locator('[data-stack-id]', { has: sword })
      .locator('button[aria-label="Card details"]'),
  );

  // Its details, at Counters and Attach to...
  await expect(bubble(page)).toContainText('6 / 9');
  await expect(page.locator('[data-tour="attach-to"]')).toBeVisible();

  // Attaching: the student is the card to press.
  await next(page);
  await expect(bubble(page)).toContainText('7 / 9');
  await expect(page.locator('[data-tour="attach-to"]')).toBeHidden();
  await expect(page.locator('.attach-overlay')).toBeVisible();

  // Attached, and the menu button.
  await next(page);
  await expect(bubble(page)).toContainText('8 / 9');
  await expect(stacks(page)).toHaveCount(1);
  await expect(boardCards(page)).toHaveCount(2);

  // The menu, open behind the tour, at Tour.
  await next(page);
  await expect(bubble(page)).toContainText('9 / 9');
  await expect(page.getByRole('menuitem', { name: 'Tour' })).toBeVisible();

  await bubble(page).getByRole('button', { name: 'Done' }).click();
  await expect(bubble(page)).toBeHidden();
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(page.getByText('Tour over')).toBeVisible();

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
  for (let i = 0; i < 3; i++) await next(page);
  await expect(boardCards(page)).toHaveCount(2);

  await page.keyboard.press('Escape');
  await expect(bubble(page)).toBeHidden();
  await expect(boardCards(page)).toHaveCount(0);

  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Tour' }).click();
  await expect(bubble(page)).toContainText('1 / 9');
});

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('the tour steps aside while the sword slides onto the student', async ({
    page,
  }) => {
    await mockScryfall(page);
    await page.goto('/');
    await intro(page).getByRole('button', { name: 'Take the tour' }).click();
    for (let i = 1; i < 7; i++) {
      await expect(bubble(page)).toContainText(`${i} / 9`);
      await next(page);
    }
    await expect(bubble(page)).toContainText('7 / 9');

    await next(page);
    await expect(page.locator('.tour')).toHaveClass(/busy/);
    await expect(page.locator('.tour')).not.toHaveClass(/busy/);
    await expect(bubble(page)).toContainText('8 / 9');
    await expect(stacks(page)).toHaveCount(1);
  });
});
