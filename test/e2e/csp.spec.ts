import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { searchText } from './scryfall';

/**
 * The Content Security Policy from `public/_headers` (#291). `vite preview`
 * doesn't serve `_headers`, so these tests put the policy on the app's own
 * responses themselves, always enforcing, and fail on any violation. A flow
 * that needs a new host or source fails here before it reaches the site.
 */
function sitePolicy(): string {
  const headers = readFileSync(
    new URL('../../public/_headers', import.meta.url),
    'utf8',
  );
  // The `/*` block's policy; the report-only name is accepted so the test
  // can run before the header is renamed.
  const match =
    /^\/\*\s*$[\s\S]*?^\s+Content-Security-Policy(?:-Report-Only)?:\s*(.+)$/m.exec(
      headers,
    );
  if (!match) throw new Error('No Content-Security-Policy for /* in _headers');
  return match[1]!.trim();
}

const IMAGE_URL = 'https://cards.scryfall.io/border_crop/front/csp-card.jpg';
const PRINT_URL = 'https://cards.scryfall.io/border_crop/front/csp-print.jpg';

const card = {
  object: 'card',
  id: 'csp-test-card',
  name: 'Policy Test Ooze',
  mana_cost: '{1}{G}',
  type_line: 'Creature — Ooze',
  power: '2',
  toughness: '2',
  set: 'e2e',
  collector_number: '1',
  scryfall_uri: 'https://scryfall.com/card/e2e/1/policy-test-ooze',
  image_status: 'highres_scan',
  image_uris: { border_crop: IMAGE_URL, normal: IMAGE_URL, small: IMAGE_URL },
};

/** Another printing of the card, for Swap art. */
const reprint = {
  ...card,
  id: 'csp-test-reprint',
  set: 'e2f',
  collector_number: '2',
  image_uris: { border_crop: PRINT_URL, normal: PRINT_URL, small: PRINT_URL },
};

// A 1x1 transparent PNG.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

/** Answers every Scryfall request locally, so tests never hit the network. */
async function mockScryfall(page: Page) {
  await page.route('https://api.scryfall.com/**', (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/cards/random') return route.fulfill({ json: card });
    if (url.pathname === '/cards/search') {
      if (url.searchParams.get('unique') === 'prints')
        return route.fulfill({
          json: { object: 'list', total_cards: 2, data: [reprint, card] },
        });
      const q = searchText(url);
      if (!q || !card.name.toLowerCase().includes(q))
        return route.fulfill({ status: 404, json: { object: 'error' } });
      return route.fulfill({ json: { object: 'list', data: [card] } });
    }
    return route.fulfill({ status: 404, json: { object: 'error' } });
  });
  await page.route('https://cards.scryfall.io/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PIXEL }),
  );
}

/** Serves the app with the site's CSP enforced, as Cloudflare Pages would. */
async function enforcePolicy(page: Page) {
  const policy = sitePolicy();
  await page.route(
    (url) => url.origin === 'http://localhost:4173',
    async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'content-security-policy': policy,
        },
      });
    },
  );
  // Before any of the app's scripts run, in every frame. A string, like
  // the evaluate calls below: the e2e tsconfig has no DOM types.
  await page.addInitScript(`
    window.cspViolations = [];
    document.addEventListener('securitypolicyviolation', (event) => {
      window.cspViolations.push(
        event.effectiveDirective + ' blocked ' + (event.blockedURI || 'inline') +
          (event.sourceFile ? ' (' + event.sourceFile + ':' + event.lineNumber + ')' : ''),
      );
    });
  `);
}

function violations(page: Page): Promise<string[]> {
  return page.evaluate<string[]>('window.cspViolations');
}

test.beforeEach(async ({ page }) => {
  await mockScryfall(page);
  await enforcePolicy(page);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'On-deck' })).toBeVisible();
});

// A short test can end while the app still loads a lazy chunk through
// `enforcePolicy`'s route, which then fails outside any test.
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }));

// Proves the policy is in force and violations are seen, so the next test
// can't pass by watching nothing.
test('the policy is enforced and its violations are caught', async ({
  page,
}) => {
  const ran = await page.evaluate<boolean>(`
    const script = document.createElement('script');
    script.textContent = 'window.inlineRan = true';
    document.head.append(script);
    window.inlineRan ?? false;
  `);

  expect(ran).toBe(false);
  await expect
    .poll(() => violations(page))
    .toContainEqual(expect.stringMatching(/^script-src-elem blocked inline/));
});

// The app adds no inline styles, so the policy allows none (#311). Vue's
// :style bindings go through the CSSOM, which CSP doesn't block.
test('inline styles are blocked', async ({ page }) => {
  const applied = await page.evaluate<boolean>(`
    const style = document.createElement('style');
    style.textContent = 'body { outline: 7px solid red; }';
    document.head.append(style);
    getComputedStyle(document.body).outlineWidth === '7px';
  `);

  expect(applied).toBe(false);
  await expect
    .poll(() => violations(page))
    .toContainEqual(expect.stringMatching(/^style-src-elem blocked inline/));
});

test.describe('the main flows', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('run without a CSP violation', async ({ page }) => {
    // Cast from On-deck.
    await page.getByRole('button', { name: 'On-deck' }).click();
    await page.getByRole('button', { name: 'Next card' }).click();
    await page.getByRole('button', { name: 'Cast to board' }).click();
    const boardCard = page
      .locator('.board-card')
      .getByRole('img', { name: card.name });
    await expect(boardCard.first()).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'On-deck' })).toBeHidden();

    // Add Card: search, then put a card on the board.
    await page.keyboard.press('/');
    await page.getByRole('option', { name: /Add card/i }).click();
    const addCard = page.getByRole('dialog', { name: 'Add card' });
    await addCard.getByRole('combobox').fill('ooze');
    await addCard.getByRole('img', { name: card.name }).first().click();
    await expect(boardCard).toHaveCount(2);
    await page.keyboard.press('Escape');
    await expect(addCard).toBeHidden();

    // Swap art, from the card's details.
    await boardCard.first().focus();
    await boardCard.first().press('Enter');
    const details = page.getByRole('dialog', { name: 'Card details' });
    await details.getByRole('button', { name: 'Swap art' }).click();
    const swap = page.getByRole('dialog', { name: 'Swap art' });
    await swap.getByRole('button', { name: /E2F #2/ }).click();
    await expect(swap).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(details).toBeHidden();

    // The event log, and exporting it.
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.getByRole('menuitem', { name: 'Event log' }).click();
    await page
      .getByRole('dialog', { name: 'Event log' })
      .getByRole('button', { name: 'Export' })
      .click();
    const exportLog = page.getByRole('dialog', { name: 'Export log' });
    await exportLog.getByRole('button', { name: 'CSV' }).click();
    const downloading = page.waitForEvent('download');
    await exportLog.getByRole('button', { name: 'Download' }).click();
    await downloading;
    await exportLog.getByRole('button', { name: 'Plain text' }).click();
    await exportLog.getByRole('button', { name: 'Copy', exact: true }).click();

    expect(await violations(page)).toEqual([]);
  });
});
