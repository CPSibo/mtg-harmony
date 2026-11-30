// Renders icon.html to the app icons in public/icons/ and to
// public/favicon.ico with Playwright's Chromium. Run with `npm run icons`
// (needs `npx playwright install chromium`).
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FAVICON_SIZES, packIco } from './ico.mjs';

const source = pathToFileURL(
  fileURLToPath(new URL('./icon.html', import.meta.url)),
).href;
const publicDir = new URL('../../public/', import.meta.url);
const outDir = new URL('icons/', publicDir);

const icons = [
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'icon-maskable-512.png', size: 512, mode: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180 },
];

// Greyscale antialiasing: subpixel text leaves colour fringes on the glyph,
// which show at favicon sizes.
const browser = await chromium.launch({ args: ['--disable-lcd-text'] });
try {
  /** Renders icon.html at `size` px square, in `mode` if given. */
  const render = async (size, mode) => {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
    });
    await page.goto(source + (mode ? `?${mode}` : ''));
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot();
    await page.close();
    return png;
  };

  for (const { file, size, mode } of icons) {
    const output = fileURLToPath(new URL(file, outDir));
    writeFileSync(output, await render(size, mode));
    console.log(`Wrote ${output}`);
  }

  // #330: the tab icon, at the sizes browsers pick from.
  const images = [];
  for (const size of FAVICON_SIZES)
    images.push({ size, png: await render(size, 'favicon') });
  const favicon = fileURLToPath(new URL('favicon.ico', publicDir));
  writeFileSync(favicon, packIco(images));
  console.log(`Wrote ${favicon}`);
} finally {
  await browser.close();
}
