import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import type { ScryfallCardResponse } from '~/composables/useScryfall';
import { useBattlefieldStore } from '~/features/battlefield';
import { onDeckOpen, useDiscordFetcherStore } from '~/features/discordFetcher';
import { useEventLogStore } from '~/features/eventLog';
import { useWidgetRegistry } from '~/features/widgets';
import SidePanel from '~/features/discordFetcher/components/SidePanel.vue';
import { makeScryfallCard } from '../../fixtures/cards';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

// The panel's open state is shared (#110): each test starts it closed.
beforeEach(() => {
  onDeckOpen.value = false;
});

let produce: (n: number) => (ScryfallCardResponse | string)[];

vi.mock('~/composables/useScryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/useScryfall')>()),
  useScryfall: () => ({
    fetch: vi.fn(),
    fetchMany: async function* (n: number) {
      for (const result of produce(n)) yield result;
    },
  }),
}));

const toasts: { title?: string; description?: string }[] = [];
vi.mock('~/composables/useToast', () => ({
  useToast: () => ({
    add: (toast: (typeof toasts)[number]) => toasts.push(toast),
  }),
}));

let fetched = 0;
const bears = (n: number) =>
  Array.from({ length: n }, () => ({
    data: makeScryfallCard({ name: `Bear ${++fetched}` }),
    date: new Date(),
  }));

/** Mounts the panel and opens its drawer. */
async function openPanel() {
  mountInApp(SidePanel);
  buttonNamed('On-deck').click();
  await flushPromises();
}

describe('SidePanel (#171)', () => {
  beforeEach(() => {
    fetched = 0;
    toasts.length = 0;
    produce = bears;
    // Stop the image preloader from touching the network.
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });
  afterEach(unmountAll);

  it('opens with nothing to cast', async () => {
    await openPanel();

    expect(document.body.textContent).toContain('Tap to fetch next card');
    expect(buttonNamed('Cast to board').disabled).toBe(true);
    expect(buttonNamed('Prev card').disabled).toBe(true);
  });

  it('fetches the next card', async () => {
    await openPanel();

    buttonNamed('Next card').click();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 1');
    expect(buttonNamed('Cast to board').disabled).toBe(false);
  });

  it('fetches from the placeholder too', async () => {
    await openPanel();

    document
      .querySelector<HTMLElement>('.on-deck-display > .cursor-pointer')!
      .click();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 1');
  });

  it('shows a toast when the fetch fails', async () => {
    produce = () => ['Scryfall is down'];
    await openPanel();

    buttonNamed('Next card').click();
    await flushPromises();

    expect(toasts).toEqual([expect.objectContaining({ title: 'Fetch Error' })]);
    expect(useDiscordFetcherStore().card).toBeNull();
  });

  it('casts the card to the board and shows the next one', async () => {
    await openPanel();
    buttonNamed('Next card').click();
    await flushPromises();

    buttonNamed('Cast to board').click();
    await flushPromises();

    expect(
      useBattlefieldStore().stacks.map((s) => s.primary.scryfallInfo.name),
    ).toEqual(['Bear 1']);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 2');
  });

  // #343: the open state is shared, so a leftover timer closed the next panel.
  it('leaves no timer behind that closes the next panel', async () => {
    await openPanel();
    // The flip, and so the wait before closing, needs the panel fully open.
    await new Promise((resolve) => setTimeout(resolve, 400));
    buttonNamed('Next card').click();
    await flushPromises();
    buttonNamed('Cast to board').click();
    await flushPromises();
    expect(onDeckOpen.value).toBe(true);

    unmountAll();
    await new Promise((resolve) => setTimeout(resolve, 1500));

    expect(onDeckOpen.value).toBe(true);
  });

  it('shows the next card after a cast from the palette, while closed', async () => {
    mountInApp(SidePanel);
    await flushPromises();
    await useDiscordFetcherStore().next();

    useWidgetRegistry()
      .allCommands.find((c) => c.id === 'onDeck.cast')!
      .execute();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 2');
    expect(document.body.textContent).not.toContain('Cast to board');
  });

  // #343: they skipped a card, while the panel's own buttons were disabled.
  it('turns its commands off while the next card loads', async () => {
    let arrive!: () => void;
    const store = useDiscordFetcherStore();
    await openPanel();
    buttonNamed('Next card').click();
    await flushPromises();
    vi.spyOn(store, 'next').mockReturnValue(
      new Promise((resolve) => (arrive = () => resolve({ success: true }))),
    );
    const applies = () =>
      ['onDeck.cast', 'onDeck.castToGraveyard', 'onDeck.clear'].map((id) =>
        useWidgetRegistry().allCommands.find((c) => c.id === id)!.enabled!(),
      );
    expect(applies()).toEqual([true, true, true]);

    buttonNamed('Next card').click();
    await flushPromises();
    expect(applies()).toEqual([false, false, false]);

    arrive();
    await flushPromises();
    expect(applies()).toEqual([true, true, true]);
  });

  describe('after a cast from the open panel', () => {
    const isOpen = () => document.body.textContent!.includes('Cast to board');

    /** Opens the panel with a card, as a pane `width` px wide. */
    async function openWithCard(width: number) {
      await openPanel();
      buttonNamed('Next card').click();
      await flushPromises();
      const panel = document.querySelector<HTMLElement>('[role="dialog"]')!;
      vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, width, window.innerHeight),
      );
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    }

    afterEach(() => vi.useRealTimers());

    it('a side pane stays open briefly, then closes', async () => {
      await openWithCard(300);

      buttonNamed('Cast to board').click();
      await flushPromises();
      await vi.advanceTimersByTimeAsync(700);
      expect(isOpen()).toBe(true);

      await vi.advanceTimersByTimeAsync(100);
      await vi.runAllTimersAsync();
      expect(isOpen()).toBe(false);
    });

    it('a side pane stays open when pressed meanwhile', async () => {
      await openWithCard(300);

      buttonNamed('Cast to graveyard').click();
      await flushPromises();
      buttonNamed('Next card').dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true }),
      );
      await vi.runAllTimersAsync();

      expect(isOpen()).toBe(true);
    });

    it('a full-screen panel closes at once, uncovering the cast', async () => {
      await openWithCard(window.innerWidth);

      buttonNamed('Cast to board').click();
      await flushPromises();

      expect(isOpen()).toBe(false);
    });
  });

  it('steps back to the previous card', async () => {
    await openPanel();
    buttonNamed('Next card').click();
    await flushPromises();
    buttonNamed('Next card').click();
    await flushPromises();

    buttonNamed('Prev card').click();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 1');
  });

  it('opens itself for Next card from the palette (#237)', async () => {
    mountInApp(SidePanel);
    await flushPromises();
    expect(document.body.textContent).not.toContain('Cast to board');

    useWidgetRegistry()
      .allCommands.find((c) => c.id === 'onDeck.next')!
      .execute();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe('Bear 1');
    expect(buttonNamed('Cast to board').disabled).toBe(false);
  });

  describe('hides while a card is dragged out of it (#256)', () => {
    const pointer = { pointerId: 1, isPrimary: true, button: 0, buttons: 1 };
    const isOpen = () => document.body.textContent!.includes('Cast to board');

    /** Opens the panel with a card, as a pane `width` px wide. */
    async function openWithCard(width: number) {
      await openPanel();
      buttonNamed('Next card').click();
      await flushPromises();
      const panel = document.querySelector<HTMLElement>('[role="dialog"]')!;
      vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, width, window.innerHeight),
      );
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    }

    /** Presses the card and drags it to `x`, in screen px. */
    async function dragTo(x: number) {
      const card = document.querySelector<HTMLElement>(
        '[title="Drag onto the board to cast"], [title^="Tap to enlarge"]',
      )!;
      card.dispatchEvent(
        new PointerEvent('pointerdown', {
          ...pointer,
          clientX: 10,
          clientY: 10,
        }),
      );
      await moveTo(x);
    }

    async function moveTo(x: number) {
      window.dispatchEvent(
        new PointerEvent('pointermove', {
          ...pointer,
          clientX: x,
          clientY: 10,
        }),
      );
      await nextTick();
    }

    async function wait(ms: number) {
      vi.advanceTimersByTime(ms);
      await nextTick();
    }

    afterEach(() => vi.useRealTimers());

    it('after 800 ms outside the pane', async () => {
      await openWithCard(300);

      await dragTo(500);
      await wait(799);
      expect(isOpen()).toBe(true);

      await wait(1);
      await vi.runAllTimersAsync();
      expect(isOpen()).toBe(false);
    });

    it('not when the card comes back over the pane in time', async () => {
      await openWithCard(300);

      await dragTo(500);
      await wait(700);
      await moveTo(100);
      await wait(700);
      await vi.runAllTimersAsync();

      expect(isOpen()).toBe(true);
    });

    it('starting over each time the card leaves', async () => {
      await openWithCard(300);

      await dragTo(500);
      await wait(700);
      await moveTo(100);
      await moveTo(500);
      await wait(700);
      expect(isOpen()).toBe(true);

      await wait(100);
      await vi.runAllTimersAsync();
      expect(isOpen()).toBe(false);
    });

    it('not when the panel fills the screen', async () => {
      await openWithCard(window.innerWidth);

      await dragTo(window.innerWidth + 50);
      await wait(2000);
      await vi.runAllTimersAsync();

      expect(isOpen()).toBe(true);
    });
  });
});

// One button cycles through every aspect of the card; a cast takes the
// previewed aspect only where the card allows it (#266).
describe('SidePanel card aspects (#266)', () => {
  const twoFaced = (layout: string) => ({
    data: makeScryfallCard({
      name: 'Front // Back',
      layout,
      image_uris: undefined,
      card_faces: [
        { name: 'Front', image_uris: { border_crop: 'front.jpg' } },
        { name: 'Back', image_uris: { border_crop: 'back.jpg' } },
      ],
    }),
    date: new Date(),
  });

  const aspectButton = () =>
    document.querySelector<HTMLButtonElement>('button[data-aspect-step]');
  const previewSrc = () =>
    document.querySelector<HTMLImageElement>('.on-deck-display img')!.src;

  /** Opens the panel showing `results`' first card. */
  async function showCard(...results: ScryfallCardResponse[]) {
    produce = (n) => results.splice(0, n);
    mountInApp(SidePanel);
    buttonNamed('On-deck').click();
    await flushPromises();
    buttonNamed('Next card').click();
    await flushPromises();
  }

  beforeEach(() => {
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });
  afterEach(unmountAll);

  it('shows no button for a card with one aspect', async () => {
    await showCard({ data: makeScryfallCard(), date: new Date() });

    expect(aspectButton()).toBeNull();
  });

  it("previews a modal double-faced card's back and casts it on that side", async () => {
    await showCard(twoFaced('modal_dfc'), bears(1)[0]!);
    expect(aspectButton()!.getAttribute('aria-label')).toBe('Show back side');

    aspectButton()!.click();
    await nextTick();

    expect(previewSrc()).toContain('back.jpg');
    expect(aspectButton()!.getAttribute('aria-label')).toBe('Show front side');
    expect(document.body.textContent).not.toContain('Casts face up');

    buttonNamed('Cast to board').click();
    await flushPromises();
    expect(useBattlefieldStore().stacks[0]!.primary.flipped).toBe(true);
  });

  it("previews a transform card's back but casts it face up", async () => {
    await showCard(twoFaced('transform'), bears(1)[0]!);

    aspectButton()!.click();
    await nextTick();

    expect(previewSrc()).toContain('back.jpg');
    expect(document.body.textContent).toContain('Casts face up');

    buttonNamed('Cast to board').click();
    await flushPromises();
    expect(useBattlefieldStore().stacks[0]!.primary.flipped).toBeFalsy();
  });

  it('shows the next card on its front', async () => {
    await showCard(twoFaced('modal_dfc'), twoFaced('modal_dfc'));
    aspectButton()!.click();
    await nextTick();

    buttonNamed('Next card').click();
    await flushPromises();

    expect(previewSrc()).toContain('front.jpg');
  });

  it('cycles from the palette too', async () => {
    await showCard(twoFaced('modal_dfc'));

    useWidgetRegistry()
      .allCommands.find((c) => c.id === 'onDeck.turn')!
      .execute();
    await nextTick();

    expect(previewSrc()).toContain('back.jpg');
  });
});

// #271: an adventure card asks whether it's cast as its creature or on its
// Adventure; a prepare card is only ever cast as its creature.
describe('SidePanel spell halves (#271)', () => {
  const twoHalves = (layout: string) => ({
    data: makeScryfallCard({
      name: 'Bonecrusher Giant // Stomp',
      layout,
      card_faces: [
        {
          name: 'Bonecrusher Giant',
          type_line: 'Creature — Giant',
          mana_cost: '{2}{R}',
        },
        {
          name: 'Stomp',
          type_line: `Instant — ${layout === 'adventure' ? 'Adventure' : 'Preparation'}`,
          mana_cost: '{1}{R}',
        },
      ],
    }),
    date: new Date(),
  });

  async function show(layout = 'adventure') {
    const results = [twoHalves(layout), ...bears(2)];
    produce = (n) => results.splice(0, n);
    mountInApp(SidePanel);
    buttonNamed('On-deck').click();
    await flushPromises();
    buttonNamed('Next card').click();
    await flushPromises();
  }

  const halfButton = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.trim().startsWith(name),
    );

  beforeEach(() => {
    toasts.length = 0;
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });
  afterEach(unmountAll);

  it('has no step button', async () => {
    await show();

    expect(document.querySelector('button[data-aspect-step]')).toBeNull();
    expect(document.body.textContent).not.toContain('Casts ');
  });

  it('asks which half before casting to the board', async () => {
    await show();

    buttonNamed('Cast to board').click();
    await flushPromises();
    expect(document.body.textContent).toContain('Which half is cast?');
    expect(useBattlefieldStore().stacks).toHaveLength(0);

    halfButton('Bonecrusher Giant')!.click();
    await flushPromises();

    expect(useBattlefieldStore().stacks[0]!.primary.presence).not.toBe(
      'adventure',
    );
  });

  it('warns that a copy cast to the board as an Adventure stops existing', async () => {
    await show();

    buttonNamed('Cast to board').click();
    await flushPromises();
    halfButton('Stomp')!.click();
    await flushPromises();

    expect(useBattlefieldStore().stacks[0]!.primary.presence).toBe('adventure');
    expect(toasts.at(-1)?.description).toMatch(/stops existing/);
  });

  it('casts the Adventure to the graveyard without a warning', async () => {
    await show();

    buttonNamed('Cast to graveyard').click();
    await flushPromises();
    halfButton('Stomp')!.click();
    await flushPromises();

    expect(useBattlefieldStore().stacks).toHaveLength(0);
    expect(toasts.some((t) => /stops existing/.test(t.description ?? ''))).toBe(
      false,
    );
    const cast = useEventLogStore().entries.find((e) => e.type === 'cast');
    expect(cast && 'half' in cast ? cast.half : undefined).toBe('Stomp');
  });

  it('casts a prepare card as its creature, without asking', async () => {
    await show('prepare');

    expect(document.querySelector('button[data-aspect-step]')).toBeNull();
    buttonNamed('Cast to board').click();
    await flushPromises();

    expect(document.body.textContent).not.toContain('Which half is cast?');
    expect(useBattlefieldStore().stacks).toHaveLength(1);
  });
});

// #271: a split card asks which half it casts, in a window like a Room's.
describe('SidePanel split cards (#271)', () => {
  const fireIce = (keywords: string[] = []) => ({
    data: makeScryfallCard({
      name: 'Fire // Ice',
      layout: 'split',
      keywords,
      card_faces: [
        { name: 'Fire', type_line: 'Instant', mana_cost: '{1}{R}' },
        { name: 'Ice', type_line: 'Instant', mana_cost: '{1}{U}' },
      ],
    }),
    date: new Date(),
  });

  async function showSplit(keywords: string[] = []) {
    const results = [fireIce(keywords), ...bears(2)];
    produce = (n) => results.splice(0, n);
    mountInApp(SidePanel);
    buttonNamed('On-deck').click();
    await flushPromises();
    buttonNamed('Next card').click();
    await flushPromises();
  }

  const halfButton = (name: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      b.textContent?.trim().startsWith(name),
    );

  beforeEach(() => {
    toasts.length = 0;
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });
  afterEach(unmountAll);

  it('has no step button', async () => {
    await showSplit(['Fuse']);

    expect(document.querySelector('button[data-aspect-step]')).toBeNull();
    expect(document.body.textContent).not.toContain('Casts ');
  });

  it('asks which half before casting to the graveyard, and logs it', async () => {
    await showSplit();

    buttonNamed('Cast to graveyard').click();
    await flushPromises();
    expect(document.body.textContent).toContain('Which half is cast?');
    expect(useEventLogStore().entries.some((e) => e.type === 'cast')).toBe(
      false,
    );

    halfButton('Ice')!.click();
    await flushPromises();

    const cast = useEventLogStore().entries.find((e) => e.type === 'cast');
    expect(cast && 'half' in cast ? cast.half : undefined).toBe('Ice');
  });

  it('asks before casting to the board, then warns', async () => {
    await showSplit(['Fuse']);

    buttonNamed('Cast to board').click();
    await flushPromises();
    expect(useBattlefieldStore().stacks).toHaveLength(0);

    halfButton('Both halves')!.click();
    await flushPromises();

    expect(useBattlefieldStore().stacks).toHaveLength(1);
    expect(toasts.at(-1)?.title).toBe('Cast Fire and Ice to the board');
  });

  // #343: the toast came before a half was picked, even if none ever was.
  it.each(['onDeck.cast', 'onDeck.castToGraveyard'])(
    "%s doesn't say it cast a card while asking which half",
    async (id) => {
      await showSplit();

      const registry = useWidgetRegistry();
      registry.run(registry.allCommands.find((c) => c.id === id)!);
      await flushPromises();

      expect(document.body.textContent).toContain('Which half is cast?');
      expect(toasts).toEqual([]);
    },
  );

  it('casts nothing when the window is cancelled', async () => {
    await showSplit();

    buttonNamed('Cast to board').click();
    await flushPromises();
    buttonNamed('Cancel').click();
    await flushPromises();

    expect(useBattlefieldStore().stacks).toHaveLength(0);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe(
      'Fire // Ice',
    );
    expect(document.body.textContent).not.toContain('Which half is cast?');
  });
});
