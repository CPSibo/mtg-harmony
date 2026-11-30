import { expect, test, type Page } from '@playwright/test';

// #305: dialogs are native <dialog>s. Escape, focus and the toasts above a
// modal are the browser's (or AppDialog's) now, not Reka's.

const IMAGE_URL = 'https://cards.scryfall.io/border_crop/front/dialog.jpg';
const card = {
  object: 'card',
  id: 'e2e-dialog-card',
  name: 'Dialog Test Bear',
  mana_cost: '{1}{G}',
  type_line: 'Creature — Bear',
  power: '2',
  toughness: '2',
  scryfall_uri: 'https://scryfall.com/card/e2e/3/dialog-test-bear',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL, normal: IMAGE_URL, small: IMAGE_URL },
};
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

test.beforeEach(async ({ page }) => {
  await page.route('https://api.scryfall.com/**', (route) =>
    new URL(route.request().url()).pathname === '/cards/random'
      ? route.fulfill({ json: card })
      : route.fulfill({ status: 404, json: { object: 'error' } }),
  );
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
});

async function openSettings(page: Page) {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  // While a menu is open or closing, Reka turns pointer events off on the
  // body, the dialog's included.
  await expect(page.getByRole('menu')).toBeHidden();
  return settings;
}

async function openStyleTab(page: Page) {
  const settings = await openSettings(page);
  await settings.getByRole('tab', { name: 'Style' }).click();
  return settings;
}

async function castOne(page: Page) {
  await page.getByRole('button', { name: 'On-deck' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Cast to board' }).click();
  const boardCard = page.locator('.board-card').getByRole('img', {
    name: card.name,
  });
  await expect(boardCard).toBeVisible();
  return boardCard;
}

// Page scripts are strings: the end-to-end tests compile without the DOM lib.

/** Whether focus is in the element `selector` names. */
const focusIn = (page: Page, selector: string) =>
  page.evaluate(
    `!!document.querySelector(${JSON.stringify(selector)})?.contains(document.activeElement)`,
  );

/** Where focus is: in the open dialog, on the body, or on the page behind. */
const WHERE_FOCUS = `(() => {
  const active = document.activeElement;
  if (!active || active === document.body) return 'body';
  return document.querySelector('dialog[open]')?.contains(active) ? 'dialog' : 'page';
})()`;

test('Escape closes a modal dialog', async ({ page }) => {
  const settings = await openSettings(page);
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
});

test('Escape closes only the dialog on top', async ({ page }) => {
  const settings = await openStyleTab(page);
  await settings.locator('button[aria-haspopup="dialog"]').click();
  const picker = page.getByRole('dialog', { name: 'Emblem style' });
  await expect(picker).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(settings).toBeVisible();
});

test('Tab stays inside a modal dialog', async ({ page }) => {
  await openSettings(page);
  await expect.poll(() => focusIn(page, 'dialog[open]')).toBe(true);

  // Past the end and round again: focus never lands on the page behind. It
  // may leave for the browser's own UI, where the page sees the body.
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(WHERE_FOCUS)).not.toBe('page');
  }
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => focusIn(page, 'dialog[open]')).toBe(true);
});

test('closing hands focus back to the opener', async ({ page }) => {
  const settings = await openStyleTab(page);
  const opener = settings.locator('button[aria-haspopup="dialog"]');
  await opener.click();
  const picker = page.getByRole('dialog', { name: 'Emblem style' });
  await expect(picker).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(opener).toBeFocused();
});

test('focus is not lost when the opener is gone', async ({ page }) => {
  const boardCard = await castOne(page);
  await boardCard.hover();
  await page.getByRole('button', { name: 'Remove card' }).click();
  const confirm = page.getByRole('alertdialog', { name: 'Confirm' });
  await confirm.getByRole('button', { name: 'Remove' }).click();
  await expect(confirm).toBeHidden();
  await expect(boardCard).toBeHidden();

  // The stack's Remove button left with the card: focus falls back to the
  // body, not into a node that's no longer in the page.
  expect(
    await page.evaluate(
      'document.activeElement === document.body || !!document.activeElement?.isConnected',
    ),
  ).toBe(true);
  // And the keyboard still works.
  await page.keyboard.press('/');
  await expect(page.getByRole('option', { name: /Add card/i })).toBeVisible();
});

test('a backdrop click closes a modal dialog', async ({ page }) => {
  const settings = await openSettings(page);
  await page.mouse.click(5, 450);
  await expect(settings).toBeHidden();
});

test('a confirm is an alertdialog', async ({ page }) => {
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'New game' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
});

test('a toast shows above an open modal and can be clicked', async ({
  page,
}) => {
  const boardCard = await castOne(page);
  await boardCard.focus();
  await boardCard.press('Enter');
  const details = page.getByRole('dialog', { name: 'Card details' });
  await expect(details).toBeVisible();

  await details.getByRole('button', { name: 'Show text' }).click();
  // In the dialog, so it's in the top layer and not inert.
  const toast = page
    .locator('dialog[open] li')
    .filter({ hasText: `Showing ${card.name} as text` });
  await expect(toast).toBeVisible();
  await toast.getByRole('button', { name: 'Close' }).click();
  await expect(toast).toBeHidden();
  await expect(details).toBeVisible();
});

// Card details' Copy menu, since Settings' selects became native (#309).
test('a menu inside a modal dialog opens above it', async ({ page }) => {
  const boardCard = await castOne(page);
  await boardCard.focus();
  await boardCard.press('Enter');
  const details = page.getByRole('dialog', { name: 'Card details' });
  await details.getByRole('button', { name: 'Copy' }).click();
  const item = page.getByRole('menuitem', { name: 'Copy card', exact: true });
  await expect(item).toBeVisible();
  // Clickable: not behind the dialog, nor inert.
  await item.click();
  await expect(page.locator('.board-card')).toHaveCount(2);
});

// A menu portals into the dialog; it must paint above the dialog's own
// positioned buttons, not under them.
test('a menu in card details is drawn above the dialog', async ({ page }) => {
  const boardCard = await castOne(page);
  await boardCard.focus();
  await boardCard.press('Enter');
  const details = page.getByRole('dialog', { name: 'Card details' });
  await details.getByRole('button', { name: 'Copy' }).click();
  // A modal menu turns pointer events off outside it, which would hide from
  // elementFromPoint what paints over it. Hit-test everything, as painted.
  await page.addStyleTag({
    content: 'dialog[open] * { pointer-events: auto !important; }',
  });

  for (const name of ['Copy card', 'Copy card + counters', 'Copy everything']) {
    const item = page.getByRole('menuitem', { name, exact: true });
    await expect(item).toBeVisible();
    const box = (await item.boundingBox())!;
    // Across its width, its icon included: covered anywhere is wrong.
    const xs = [0.05, 0.1, 0.2, 0.35, 0.5, 0.75, 0.95].map(
      (f) => box.x + box.width * f,
    );
    const onTop = await page.evaluate(
      `${JSON.stringify(xs)}.every((x) =>
        !!document.elementFromPoint(x, ${box.y + box.height / 2})?.closest('[role=menuitem]'))`,
    );
    expect(onTop, name).toBe(true);
  }
});
