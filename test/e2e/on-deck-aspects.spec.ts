import { expect, test, type Page } from '@playwright/test';

// #266: On-deck previews each side of a card, and a cast takes the previewed
// side only where the card allows it. A card cast on another side lands as
// previewed, then flips over.

const image = (name: string) =>
  `https://cards.scryfall.io/border_crop/front/${name}.jpg`;

const twoFaced = (layout: string, name: string) => ({
  object: 'card',
  id: `e2e-${layout}`,
  name,
  layout,
  scryfall_uri: `https://scryfall.com/card/e2e/1/${layout}`,
  image_status: 'highres_scan',
  card_faces: name.split(' // ').map((face, i) => ({
    name: face,
    type_line: 'Creature — Ooze',
    image_uris: { border_crop: image(`${layout}-${i ? 'back' : 'front'}`) },
  })),
});

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

async function mockScryfall(page: Page, card: object) {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/random') return route.fulfill({ json: card });
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
}

/** Opens On-deck on `card` and shows its back. */
async function previewBack(page: Page, card: { name: string }, motion = true) {
  await mockScryfall(page, card);
  await page.goto('/');
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  // With motion, once the new card has flipped face up: mid-flip it's
  // edge-on, with nothing to fly.
  if (motion) {
    await expect(page.locator('.on-deck-back')).toBeAttached();
    await expect(page.locator('.on-deck-back')).toHaveCount(0);
  }
  await page.getByRole('button', { name: 'Show back side' }).click();
  await expect(
    page.getByRole('button', { name: 'Show front side' }),
  ).toBeVisible();
}

const boardImage = (page: Page, name: string) =>
  page.locator('.board-card').getByRole('img', { name });

test("casts a modal double-faced card on the back it's previewed on", async ({
  page,
}) => {
  const card = twoFaced('modal_dfc', 'Sunny Ooze // Moony Ooze');
  await previewBack(page, card, false);
  await expect(page.getByText('Casts face up')).toBeHidden();

  await page.getByRole('button', { name: 'Cast to board' }).click();

  await expect(boardImage(page, card.name)).toHaveCSS(
    'background-image',
    /modal_dfc-back/,
  );
});

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('a transform card previewed on its back lands as previewed, then flips face up', async ({
    page,
  }) => {
    const card = twoFaced('transform', 'Day Ooze // Night Ooze');
    await previewBack(page, card);
    await expect(page.getByText('Casts face up')).toBeVisible();

    await page.getByRole('button', { name: 'Cast to board' }).click();

    // The previewed back, laid over the board card while it flips.
    const shown = page.locator('body > img[src*="transform-back"]');
    await expect(shown).toBeAttached();
    await expect(shown).not.toBeAttached();
    await expect(boardImage(page, card.name)).toHaveCSS(
      'background-image',
      /transform-front/,
    );
  });

  test('a dropped card flips over where it lands too', async ({ page }) => {
    const card = twoFaced('transform', 'Day Ooze // Night Ooze');
    await previewBack(page, card);

    const preview = page.locator('.on-deck-display img');
    const box = (await preview.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(900, 400, { steps: 10 });
    await page.mouse.up();

    const shown = page.locator('body > img[src*="transform-back"]');
    await expect(shown).toBeAttached();
    await expect(shown).not.toBeAttached();
    await expect(boardImage(page, card.name)).toHaveCSS(
      'background-image',
      /transform-front/,
    );
  });
});
