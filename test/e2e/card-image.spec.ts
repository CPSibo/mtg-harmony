import { expect, test } from '@playwright/test';

// #292: a ' in a card's image URL mustn't end the CSS string around it and
// lose the image. Tested here rather than in a unit test: happy-dom drops a
// valid url("…") with a ' in it.

const IMAGE_URL = "https://cards.scryfall.io/border_crop/front/ooze's-card.jpg";

const card = {
  object: 'card',
  id: 'e2e-quoted-image',
  name: 'Quoted Ooze',
  type_line: 'Creature — Ooze',
  scryfall_uri: 'https://scryfall.com/card/e2e/1/quoted-ooze',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL },
};

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/random') return route.fulfill({ json: card });
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  await page.goto('/');
  // The app mounts after the page loads: keys sent before then are lost.
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
});

test("shows a card whose image URL has a ' in it", async ({ page }) => {
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Cast to board' }).click();

  await expect(
    page.locator('.board-card').getByRole('img', { name: card.name }),
  ).toHaveCSS('background-image', /ooze's-card\.jpg/);
});
