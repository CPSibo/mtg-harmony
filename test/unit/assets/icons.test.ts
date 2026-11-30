import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The script is plain JS with no types.
import { neededIcons } from '../../../scripts/icons/lucide.mjs';
import { MODIFIERS } from '~/types/MtgConcepts';

// Read from disk: Vitest empties CSS imports.
const iconsCss = readFileSync('app/assets/css/icons.css', 'utf8');

/** The icon classes `icons.css` defines, without the dot. */
const defined = new Set(
  [...iconsCss.matchAll(/\.(i-lucide-[a-z0-9-]+)\s*\{/g)].map((m) => m[1]),
);

// #100, #304: icons ship in the bundle, as CSS classes.
describe('Lucide icon classes', () => {
  it('cover every icon the app and Nuxt UI use', () => {
    const missing = [...(neededIcons() as Set<string>)]
      .map((name) => `i-lucide-${name}`)
      .filter((name) => !defined.has(name));

    expect(missing, 'run `npm run icons:lucide`').toEqual([]);
  });

  it('draw each icon as a mask on the text color', () => {
    expect(iconsCss).toMatch(/background-color:\s*currentColor/);
    expect(iconsCss).toMatch(/mask:\s*var\(--icon\)/);
    expect(iconsCss).toMatch(
      /\.i-lucide-copy\s*\{\s*--icon:\s*url\("data:image\/svg\+xml,/,
    );
  });

  it('sit under the utilities, so size and color classes win', () => {
    expect(iconsCss).toMatch(/^@layer components\s*\{/m);
  });

  // #273: drawn heavier beside mana-font's solid glyphs (ModifierSymbol).
  it('come heavier for the modifier symbols', () => {
    const symbols = MODIFIERS.map((m) => m.symbol).filter((s) =>
      s.startsWith('i-lucide-'),
    );

    expect(symbols.length).toBeGreaterThan(0);
    for (const symbol of symbols)
      expect(iconsCss).toMatch(
        new RegExp(
          String.raw`\.icon-heavy\.${symbol}\s*\{[^}]*stroke-width='3\.5'`,
        ),
      );
  });

  it('no longer need the Iconify runtime', () => {
    const main = readFileSync('app/main.ts', 'utf8');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      dependencies: Record<string, string>;
    };

    expect(main).not.toMatch(/@iconify/);
    expect(pkg.dependencies).not.toHaveProperty('@iconify/vue');
    expect(pkg.dependencies).not.toHaveProperty('@iconify-json/lucide');
  });
});
