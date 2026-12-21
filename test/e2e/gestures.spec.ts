import { expect, test, type Page } from '@playwright/test';

// #341: gestures and keys that overlap: two fingers, a drag and the wheel, a
// dialog and the board's shortcuts.

const IMAGE_URL = 'https://cards.scryfall.io/border_crop/front/gesture.jpg';
const card = {
  object: 'card',
  id: 'e2e-gesture-card',
  name: 'Gesture Test Ooze',
  mana_cost: '{1}{G}',
  type_line: 'Creature — Ooze',
  scryfall_uri: 'https://scryfall.com/card/e2e/3/gesture-test-ooze',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL },
};
// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

const boardCard = (page: Page) =>
  page.locator('.board').getByRole('img', { name: card.name });

/** The board's pan and zoom, from where its 5000 px canvas is on screen. */
async function view(page: Page) {
  const box = (await page.locator('.board').boundingBox())!;
  return { x: box.x, y: box.y, scale: box.width / 5000 };
}

test.beforeEach(async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) =>
    route.fulfill({ json: card }),
  );
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Cast to board' }).click();
  await expect(boardCard(page)).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'On-deck' })).toBeHidden();
});

test('keys pressed in a modal leave the board behind it alone', async ({
  page,
}) => {
  await page.keyboard.press('s');
  await page.keyboard.press('a');
  await page.keyboard.press('t');
  await page.keyboard.press('t');
  await expect(page.locator('.board-card.tapped')).toHaveCount(1);

  await boardCard(page).press('Enter');
  const details = page.getByRole('dialog', { name: 'Card details' });
  await expect(details).toBeVisible();
  await page.keyboard.press('u');
  await page.keyboard.press('u');
  await expect(page.locator('.board-card.tapped')).toHaveCount(1);

  // The same keys work again once it's closed.
  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await page.keyboard.press('u');
  await page.keyboard.press('u');
  await expect(page.locator('.board-card.tapped')).toHaveCount(0);
});

test('a wheel zoom mid-drag keeps the card under the pointer', async ({
  page,
}) => {
  const box = (await boardCard(page).boundingBox())!;
  const at = { x: box.x + 40, y: box.y + 60 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x + 250, at.y + 100, { steps: 4 });
  const before = await view(page);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, 100);
  await expect
    .poll(async () => (await view(page)).scale)
    .toBeLessThan(before.scale * 0.65);
  await page.mouse.move(at.x + 252, at.y + 100);

  await expect(async () => {
    const now = (await boardCard(page).boundingBox())!;
    expect(at.x + 252).toBeGreaterThan(now.x);
    expect(at.x + 252).toBeLessThan(now.x + now.width);
    expect(at.y + 100).toBeGreaterThan(now.y);
    expect(at.y + 100).toBeLessThan(now.y + now.height);
  }).toPass({ timeout: 2000 });
  await page.mouse.up();
});

test.describe('on touch', () => {
  test.use({ hasTouch: true });

  test('a finger lifted while another drags a card is forgotten', async ({
    page,
  }) => {
    const cdp = await page.context().newCDPSession(page);
    const send = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      ...touchPoints: { x: number; y: number; id: number }[]
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const box = (await boardCard(page).boundingBox())!;
    const pan = { x: 80, y: 600, id: 11 };
    const drag = { x: box.x + 40, y: box.y + 60, id: 12 };
    const dragged = { ...drag, x: drag.x + 40 };

    await send('touchStart', pan);
    await send('touchStart', pan, drag);
    await send('touchMove', pan, dragged);
    await expect(page.locator('.board-card-stack.dragging')).toHaveCount(1);
    // The panning finger lifts first: it's no longer among the points.
    await send('touchMove', dragged);
    await send('touchEnd');
    await expect(page.locator('.board-card-stack.dragging')).toHaveCount(0);

    // A new finger, with an identifier of its own, as on iOS.
    const before = await view(page);
    await send('touchStart', { x: 300, y: 600, id: 13 });
    for (const x of [320, 360, 400])
      await send('touchMove', { x, y: 600, id: 13 });
    await send('touchEnd');

    await expect
      .poll(async () => (await view(page)).x - before.x)
      .toBeCloseTo(100, 0);
    expect((await view(page)).scale).toBeCloseTo(before.scale);
  });
});
