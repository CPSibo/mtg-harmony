import { describe, expect, it, vi } from 'vitest';

// #325: each style's drawing code loads only when asked for. A module's mock
// factory runs the first time something imports it, so `loaded` records
// which drawing modules have been imported.
const { loaded, track } = vi.hoisted(() => {
  const loaded = new Set<string>();
  const track = (name: string) => async (original: () => Promise<unknown>) => {
    loaded.add(name);
    return original();
  };
  return { loaded, track };
});
vi.mock('~/features/boardBackground/emblems/brushed', track('brushed'));
vi.mock('~/features/boardBackground/emblems/deco', track('deco'));
vi.mock('~/features/boardBackground/emblems/knot', track('knot'));
vi.mock('~/features/boardBackground/emblems/mana', track('mana'));
vi.mock('~/features/boardBackground/emblems/stars', track('stars'));
vi.mock('~/features/boardBackground/emblems/stone', track('stone'));

describe('emblem style loading (#325)', () => {
  it('imports no drawing code with the style list, the tile or the settings', async () => {
    const { EMBLEM_STYLES } =
      await import('~/features/boardBackground/emblems');
    await import('~/features/boardBackground/tile');
    await import('~/stores/settings');
    expect(EMBLEM_STYLES).toHaveLength(9);
    expect([...loaded]).toEqual([]);
  });

  it("won't draw a style before it's loaded", async () => {
    const { emblemBody } = await import('~/features/boardBackground/emblems');
    expect(() => emblemBody('knot', 'R')).toThrow(/knot/);
  });

  it('loads only the styles asked for', async () => {
    const { emblemBody, loadEmblemStyles } =
      await import('~/features/boardBackground/emblems');
    await loadEmblemStyles(['knot']);
    expect([...loaded]).toEqual(['knot']);
    expect(emblemBody('knot', 'R')).toMatch(/<path/);
  });

  it('loads every style when asked for none in particular', async () => {
    const { EMBLEM_STYLES, emblemBody, loadEmblemStyles } =
      await import('~/features/boardBackground/emblems');
    await loadEmblemStyles();
    expect([...loaded].sort()).toEqual([
      'brushed',
      'deco',
      'knot',
      'mana',
      'stars',
      'stone',
    ]);
    for (const { id } of EMBLEM_STYLES)
      expect(emblemBody(id, 'W')).not.toBe('');
  });
});
