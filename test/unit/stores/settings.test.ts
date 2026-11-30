import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { useSettingsStore } from '~/stores/settings';

type Store = ReturnType<typeof useSettingsStore>;

/** Lets the debounced save run, then builds the store again from storage. */
async function reload() {
  await nextTick();
  vi.runAllTimers();
  setActivePinia(createPinia());
  return useSettingsStore();
}

describe('settings store', () => {
  // #24: imagesEnabled wasn't watched, so it was never saved.
  it.each<[string, (store: Store) => void, (store: Store) => boolean]>([
    [
      'wakeLockEnabled',
      (s) => s.setWakeLockEnabled(false),
      (s) => s.wakeLockEnabled,
    ],
    ['imagesEnabled', (s) => s.setImagesEnabled(false), (s) => s.imagesEnabled],
    [
      'cardOutlineEnabled',
      (s) => s.setCardOutlineEnabled(false),
      (s) => s.cardOutlineEnabled,
    ],
  ])('saves %s', async (_name, change, read) => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(read(store)).toBe(true);

    change(store);

    expect(read(await reload())).toBe(false);
  });

  // #104
  it('saves the pointer easing and ignores invalid values', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.pointerSmoothing).toBe(0);

    store.setPointerSmoothing(20);
    expect((await reload()).pointerSmoothing).toBe(20);

    for (const bad of ['ease', -5, 500]) {
      localStorage.setItem(
        'mtg-harmony_settings',
        JSON.stringify([{ version: 2, pointerSmoothing: 1 }, bad, 1]),
      );
      setActivePinia(createPinia());
      expect(useSettingsStore().pointerSmoothing, String(bad)).toBe(0);
    }
  });
  // #159: moved here from the fetcher store, so Reset app restores them.
  it('saves the On-deck settings and ignores invalid values', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.fetchCardCount).toBe(10);
    expect(store.minQueuedCardCount).toBe(3);
    expect(store.preloadImagesEnabled).toBe(true);

    store.fetchCardCount = 5;
    store.minQueuedCardCount = 2;
    store.preloadImagesEnabled = false;
    const reloaded = await reload();
    expect(reloaded.fetchCardCount).toBe(5);
    expect(reloaded.minQueuedCardCount).toBe(2);
    expect(reloaded.preloadImagesEnabled).toBe(false);

    for (const bad of ['many', 0, 2.5, 51]) {
      localStorage.setItem(
        'mtg-harmony_settings',
        JSON.stringify([{ fetchCardCount: 1, minQueuedCardCount: 1 }, bad]),
      );
      setActivePinia(createPinia());
      expect(useSettingsStore().fetchCardCount, String(bad)).toBe(10);
      expect(useSettingsStore().minQueuedCardCount, String(bad)).toBe(3);
    }
  });

  it('reset restores every setting, On-deck included', () => {
    const store = useSettingsStore();
    store.setImagesEnabled(false);
    store.fetchCardCount = 20;
    store.minQueuedCardCount = 5;
    store.preloadImagesEnabled = false;

    store.reset();

    expect(store.imagesEnabled).toBe(true);
    expect(store.fetchCardCount).toBe(10);
    expect(store.minQueuedCardCount).toBe(3);
    expect(store.preloadImagesEnabled).toBe(true);
  });

  // #246
  it('saves the board background and its colors', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.boardBackgroundEnabled).toBe(true);
    expect(store.boardColors).toEqual([]);
    expect(store.boardSpotlightsEnabled).toBe(false);

    store.setBoardBackgroundEnabled(false);
    store.setBoardColors(['G', 'W', 'G', 'C']);
    store.setBoardSpotlightsEnabled(true);
    expect(store.boardColors).toEqual(['W', 'G', 'C']);

    const reloaded = await reload();
    expect(reloaded.boardBackgroundEnabled).toBe(false);
    expect(reloaded.boardColors).toEqual(['W', 'G', 'C']);
    expect(reloaded.boardSpotlightsEnabled).toBe(true);

    reloaded.reset();
    expect(reloaded.boardBackgroundEnabled).toBe(true);
    expect(reloaded.boardColors).toEqual([]);
    expect(reloaded.boardSpotlightsEnabled).toBe(false);
  });

  it('saves auto board colors, on by default', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.boardColorsAuto).toBe(true);

    store.setBoardColorsAuto(false);
    const reloaded = await reload();
    expect(reloaded.boardColorsAuto).toBe(false);

    reloaded.reset();
    expect(reloaded.boardColorsAuto).toBe(true);
  });

  // #250
  it('saves the emblem style, colored mana outlines by default', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.boardEmblemStyle).toBe('manaTinted');

    store.setBoardEmblemStyle('knot');
    const reloaded = await reload();
    expect(reloaded.boardEmblemStyle).toBe('knot');

    reloaded.reset();
    expect(reloaded.boardEmblemStyle).toBe('manaTinted');
  });

  it('ignores an unknown saved emblem style', () => {
    localStorage.setItem(
      'mtg-harmony_settings',
      JSON.stringify({ boardEmblemStyle: 'neon', version: 1 }),
    );
    setActivePinia(createPinia());
    expect(useSettingsStore().boardEmblemStyle).toBe('manaTinted');
  });

  it('toggles one board color at a time', () => {
    const store = useSettingsStore();
    store.toggleBoardColor('R');
    store.toggleBoardColor('U');
    expect(store.boardColors).toEqual(['U', 'R']);
    store.toggleBoardColor('R');
    expect(store.boardColors).toEqual(['U']);
  });

  it('ignores invalid saved board colors', () => {
    for (const bad of ['WUB', 3]) {
      localStorage.setItem(
        'mtg-harmony_settings',
        JSON.stringify([
          {
            boardColors: 1,
            boardBackgroundEnabled: 1,
            boardSpotlightsEnabled: 1,
          },
          bad,
        ]),
      );
      setActivePinia(createPinia());
      expect(useSettingsStore().boardColors, String(bad)).toEqual([]);
      expect(useSettingsStore().boardBackgroundEnabled, String(bad)).toBe(true);
      expect(useSettingsStore().boardSpotlightsEnabled, String(bad)).toBe(
        false,
      );
    }
  });

  // #108
  it('saves the drag menu delay and ignores invalid values', async () => {
    vi.useFakeTimers();
    const store = useSettingsStore();
    expect(store.dragMenuDelay).toBe(500);

    store.setDragMenuDelay(1500);
    expect((await reload()).dragMenuDelay).toBe(1500);

    for (const bad of ['slow', 0, 100, 60000]) {
      localStorage.setItem(
        'mtg-harmony_settings',
        JSON.stringify([{ version: 2, dragMenuDelay: 1 }, bad, 1]),
      );
      setActivePinia(createPinia());
      expect(useSettingsStore().dragMenuDelay, String(bad)).toBe(500);
    }
  });

  // #111
  describe('easing from the first input', () => {
    it.each([
      ['mouse', 10],
      ['keyboard', 10],
      ['touch', 0],
      ['pen', 0],
    ] as const)('sets %s to %i ms on first use, once', (input, ms) => {
      const store = useSettingsStore();

      store.chooseEasingFor(input);
      // A later input of the other kind changes nothing.
      store.chooseEasingFor(ms ? 'touch' : 'mouse');

      expect(store.pointerSmoothing).toBe(ms);
    });

    it('leaves an easing set by hand alone', () => {
      const store = useSettingsStore();
      store.setPointerSmoothing(20);

      store.chooseEasingFor('touch');

      expect(store.pointerSmoothing).toBe(20);
    });

    it('leaves saved settings alone', async () => {
      vi.useFakeTimers();
      const store = useSettingsStore();
      store.setPointerSmoothing(20);

      const reloaded = await reload();
      reloaded.chooseEasingFor('touch');

      expect(reloaded.pointerSmoothing).toBe(20);
    });

    it('leaves settings saved before #111 alone', () => {
      localStorage.setItem(
        'mtg-harmony_settings',
        JSON.stringify([{ version: 2, pointerSmoothing: 1 }, 20, 1]),
      );
      const store = useSettingsStore();

      store.chooseEasingFor('touch');

      expect(store.pointerSmoothing).toBe(20);
    });

    it('remembers the choice', async () => {
      vi.useFakeTimers();
      const store = useSettingsStore();
      store.chooseEasingFor('mouse');

      const reloaded = await reload();
      reloaded.chooseEasingFor('touch');

      expect(reloaded.pointerSmoothing).toBe(10);
    });

    it('sets it again on the visit after a reset', async () => {
      vi.useFakeTimers();
      const store = useSettingsStore();
      store.chooseEasingFor('touch');
      store.setPointerSmoothing(20);

      store.reset();
      const reloaded = await reload();
      reloaded.chooseEasingFor('mouse');

      expect(reloaded.pointerSmoothing).toBe(10);
    });
  });

  // #242
  describe('when the browser asks to save data', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-data: reduce)',
      }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('starts with images and preloading off', () => {
      const store = useSettingsStore();
      expect(store.imagesEnabled).toBe(false);
      expect(store.preloadImagesEnabled).toBe(false);
    });

    it('keeps a saved choice', async () => {
      vi.useFakeTimers();
      const store = useSettingsStore();
      store.setImagesEnabled(true);
      store.preloadImagesEnabled = true;

      const reloaded = await reload();
      expect(reloaded.imagesEnabled).toBe(true);
      expect(reloaded.preloadImagesEnabled).toBe(true);
    });

    it('reset goes back to the preference', () => {
      const store = useSettingsStore();
      store.setImagesEnabled(true);
      store.preloadImagesEnabled = true;

      store.reset();

      expect(store.imagesEnabled).toBe(false);
      expect(store.preloadImagesEnabled).toBe(false);
    });
  });
});
