import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Read from disk: Vitest empties CSS imports.
const mainCss = readFileSync('app/assets/css/main.css', 'utf8');

function* sources(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(path);
    else if (/\.(vue|ts|css)$/.test(entry.name)) yield path;
  }
}

const app = [...sources('app')].map((file) => readFileSync(file, 'utf8'));

/** Tailwind's theme namespace for each utility that takes a color. */
const NAMESPACE: Record<string, string> = {
  text: 'text-color',
  bg: 'background-color',
  border: 'border-color',
  ring: 'ring-color',
  divide: 'divide-color',
  outline: 'outline-color',
  stroke: 'stroke',
};

const SEMANTIC = [
  'default',
  'dimmed',
  'muted',
  'toned',
  'highlighted',
  'inverted',
  'elevated',
  'accented',
];
const SEMANTIC_CLASS = new RegExp(
  String.raw`(?<![\w-])(${Object.keys(NAMESPACE).join('|')})-(${SEMANTIC.join('|')})(?![\w-])`,
  'g',
);
const NAMED = [
  'primary',
  'secondary',
  'success',
  'info',
  'warning',
  'error',
  'neutral',
];

// #310: the theme is the app's own, not Nuxt UI's.
describe('the theme', () => {
  it('defines every semantic color utility the app uses', () => {
    const used = new Set<string>();
    for (const source of app)
      for (const [, utility, name] of source.matchAll(SEMANTIC_CLASS))
        used.add(`--${NAMESPACE[utility!]}-${name}`);

    expect(used.size).toBeGreaterThan(0);
    const missing = [...used].filter((token) => !mainCss.includes(`${token}:`));
    expect(missing).toEqual([]);
  });

  it('defines the named colors and their shades', () => {
    for (const name of NAMED) {
      if (name !== 'neutral') expect(mainCss).toContain(`--color-${name}:`);
      for (const shade of [50, 400, 900, 950])
        expect(mainCss).toContain(`--color-${name}-${shade}:`);
    }
  });

  it('defines every theme variable the app reads', () => {
    const read = new Set<string>();
    for (const source of app)
      for (const [, name] of source.matchAll(
        /var\((--(?:ui|fill|stroke)-[a-z0-9-]+)/g,
      ))
        read.add(name!);

    expect(read.size).toBeGreaterThan(0);
    const missing = [...read].filter((name) => !mainCss.includes(`${name}:`));
    expect(missing).toEqual([]);
  });

  it('defines every animation the app plays', () => {
    const played = new Set<string>();
    const defined = new Set<string>();
    for (const source of app) {
      for (const [, name] of source.matchAll(
        /animation(?:-name)?:\s*([a-z][\w-]*)/g,
      ))
        if (name !== 'none') played.add(name!);
      for (const [, name] of source.matchAll(/@keyframes\s+([\w-]+)/g))
        defined.add(name!);
    }

    expect(played.size).toBeGreaterThan(0);
    expect([...played].filter((name) => !defined.has(name))).toEqual([]);
  });

  it('comes without Nuxt UI', () => {
    const main = readFileSync('app/main.ts', 'utf8');
    const vite = readFileSync('vite.config.ts', 'utf8');
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };

    expect(mainCss).not.toMatch(/@nuxt\/ui/);
    expect(main).not.toMatch(/@nuxt\/ui/);
    expect(vite).not.toMatch(/@nuxt\/ui/);
    expect(pkg.dependencies).not.toHaveProperty('@nuxt/ui');
    expect(pkg.devDependencies).toHaveProperty('@tailwindcss/vite');
  });
});
