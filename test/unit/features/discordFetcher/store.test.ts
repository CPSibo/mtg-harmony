import { stringify } from 'devalue';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, isReactive } from 'vue';
import { flushSaves } from '~/composables/useLocalStorage';
import type { ScryfallCardResponse } from '~/composables/useScryfall';
import {
  OFFLINE_MESSAGE,
  useDiscordFetcherStore,
} from '~/features/discordFetcher';
import { useBattlefieldStore } from '~/features/battlefield';
import { useEventLogStore } from '~/features/eventLog';
import { useSettingsStore } from '~/stores/settings';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';

const STORAGE_KEY = 'mtg-harmony_discordFetcher';

type FetchManyResult = ScryfallCardResponse | string;

/**
 * What the mocked Scryfall yields. By default every call yields `n` new
 * cards named "Card 1", "Card 2", … in fetch order; a test can replace this
 * to return errors or throw.
 */
let produce: (n: number) => FetchManyResult[];

const fetchMany = vi.fn(async function* (
  n: number,
  _signal?: AbortSignal,
): AsyncGenerator<FetchManyResult, void, unknown> {
  for (const result of produce(n)) {
    await Promise.resolve(); // Arrive one at a time, like real requests.
    yield result;
  }
});

vi.mock('~/composables/useScryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/useScryfall')>()),
  useScryfall: () => ({ fetch: vi.fn(), fetchMany }),
}));

let fetchedSoFar = 0;

function namedCards(n: number): FetchManyResult[] {
  return Array.from({ length: n }, () => ({
    data: makeScryfallCard({ name: `Card ${++fetchedSoFar}` }),
    date: new Date(),
  }));
}

/** Waits for any background fetch the store started to finish. */
async function settle(store: ReturnType<typeof useDiscordFetcherStore>) {
  await vi.waitFor(() => expect(store.fetchingCards).toBe(false));
}

/** Names of the cards On-deck has shown, oldest first, from the log. */
function shownNames() {
  return useEventLogStore()
    .entries.filter((e) => e.type === 'fetched')
    .map((e) => ('card' in e ? e.card.name : ''));
}

describe('discord fetcher store', () => {
  beforeEach(() => {
    fetchedSoFar = 0;
    produce = namedCards;
    fetchMany.mockClear();
    // Stop the image preloader from touching the network.
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });

  describe('next', () => {
    it('fetches a batch, shows its first card and queues the rest', async () => {
      const store = useDiscordFetcherStore();

      const result = await store.next();
      await settle(store);

      expect(result).toEqual({ success: true });
      expect(fetchMany).toHaveBeenCalledExactlyOnceWith(
        10,
        expect.any(AbortSignal),
      );
      expect(store.card?.scryfallInfo.name).toBe('Card 1');
      expect(store.queue.map((c) => c.scryfallInfo.name)).toEqual(
        Array.from({ length: 9 }, (_, i) => `Card ${i + 2}`),
      );
    });

    it('maps Scryfall cards to untapped board cards', async () => {
      const scryfallCard = makeScryfallCard({ name: 'Pacifism' });
      produce = () => [{ data: scryfallCard, date: new Date() }];
      const store = useDiscordFetcherStore();

      await store.next();

      expect(store.card).toMatchObject({
        scryfallInfo: scryfallCard,
        tapped: false,
        faceNumber: 0,
      });
      expect(store.card?.modifiers.size).toBe(0);
      // #23: On-deck cards get instance IDs, not the Scryfall ID.
      expect(store.card?.id).not.toBe(scryfallCard.id);
    });

    it('takes queued cards without fetching again', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      await store.next();
      await store.next();

      expect(store.card?.scryfallInfo.name).toBe('Card 3');
      expect(store.queue).toHaveLength(7);
      expect(fetchMany).toHaveBeenCalledOnce();
    });

    it('tops up in the background when fewer than 3 cards are queued', async () => {
      const store = useDiscordFetcherStore();
      await store.next(); // 9 queued.
      await settle(store);

      for (let i = 0; i < 6; i++) await store.next(); // 3 queued.
      expect(fetchMany).toHaveBeenCalledOnce();

      await store.next(); // 2 queued.
      await settle(store);

      expect(fetchMany).toHaveBeenCalledTimes(2);
      expect(store.queue).toHaveLength(12);
      expect(store.card?.scryfallInfo.name).toBe('Card 8');
    });

    it('reports an error and stays put when no card arrives', async () => {
      produce = () => ['Scryfall is down', 'Scryfall is down'];
      const store = useDiscordFetcherStore();

      const result = await store.next();

      expect(result).toEqual({
        success: false,
        error: 'Could not fetch any cards: Scryfall is down; Scryfall is down',
      });
      expect(store.card).toBeNull();
      expect(shownNames()).toEqual([]);
    });

    it('gives overlapping calls a card each when one arrives at a time (#287)', async () => {
      // The first fetch brings one card; later ones bring the usual batch.
      produce = (n) => namedCards(fetchMany.mock.calls.length === 1 ? 1 : n);
      const store = useDiscordFetcherStore();

      const results = await Promise.all([store.next(), store.next()]);
      await settle(store);

      expect(results).toEqual([{ success: true }, { success: true }]);
      expect(shownNames()).toEqual(['Card 1', 'Card 2']);
      expect(store.card?.scryfallInfo.name).toBe('Card 2');
    });

    it('reports a generic error when the fetch throws', async () => {
      produce = () => {
        throw new Error('network');
      };
      const store = useDiscordFetcherStore();

      const result = await store.next();

      expect(result).toEqual({ success: false, error: 'Could not fetch card' });
      expect(store.fetchingCards).toBe(false);
    });
  });

  describe('fetchCards', () => {
    it('keeps the cards that arrived and reports the errors', async () => {
      produce = () => [...namedCards(1), 'Card had no image', ...namedCards(1)];
      const store = useDiscordFetcherStore();

      const result = await store.fetchCards(3);

      expect(result).toEqual({ success: true, error: 'Card had no image' });
      expect(store.queue).toHaveLength(2);
    });

    it('shares one request between overlapping calls', async () => {
      const store = useDiscordFetcherStore();

      const [a, b] = await Promise.all([
        store.fetchCards(2),
        store.fetchCards(5),
      ]);

      expect(fetchMany).toHaveBeenCalledExactlyOnceWith(
        2,
        expect.any(AbortSignal),
      );
      expect(a).toEqual(b);
      expect(store.queue).toHaveLength(2);
    });

    it('uses the batch size when no count is given', async () => {
      const store = useDiscordFetcherStore();

      await store.fetchCards(undefined);

      expect(fetchMany).toHaveBeenCalledExactlyOnceWith(
        10,
        expect.any(AbortSignal),
      );
    });

    // #159: On-deck's settings live in the settings store.
    it("uses the settings store's batch size and minimum queue", async () => {
      const settings = useSettingsStore();
      settings.fetchCardCount = 4;
      settings.minQueuedCardCount = 2;
      const store = useDiscordFetcherStore();

      await store.next(); // 3 queued.
      await settle(store);
      expect(fetchMany).toHaveBeenLastCalledWith(4, expect.any(AbortSignal));
      await store.next(); // 2 queued.
      expect(fetchMany).toHaveBeenCalledOnce();
      await store.next(); // 1 queued: top up.
      await settle(store);

      expect(fetchMany).toHaveBeenCalledTimes(2);
    });
  });

  // #36, #38: what was shown lives in the event log.
  describe('event log', () => {
    it('logs a card when it is shown, not when it is queued', async () => {
      const store = useDiscordFetcherStore();

      await store.next();
      await store.next();
      await settle(store);

      expect(shownNames()).toEqual(['Card 1', 'Card 2']);
      const entry = useEventLogStore().entries[0];
      expect(entry && 'card' in entry && entry.card.instanceId).toBeTruthy();
    });

    it('does not log again when stepping back and forward', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await settle(store);

      store.prev();
      await store.next();

      expect(shownNames()).toEqual(['Card 1', 'Card 2']);
    });
  });

  // #175: for instants, sorceries and anything else that doesn't stay.
  describe('castToGraveyard', () => {
    it('logs the card as cast to the graveyard, with no stack', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      await store.castToGraveyard();

      const cast = useEventLogStore().entries.find((e) => e.type === 'cast')!;
      expect(cast).toMatchObject({
        type: 'cast',
        toGraveyard: true,
        card: { name: 'Card 1' },
      });
      expect(useBattlefieldStore().stacks).toHaveLength(0);
    });

    it('shows the next card', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      await store.castToGraveyard();

      expect(store.card?.scryfallInfo.name).toBe('Card 2');
    });

    it('does nothing without a card', () => {
      const store = useDiscordFetcherStore();

      store.castToGraveyard();

      expect(useEventLogStore().entries).toHaveLength(0);
    });
  });

  // Casting reveals the next card, as Discord does.
  describe('castToBoard', () => {
    it('puts a new instance of the card on the board', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);
      const shown = store.card!;

      const { stack } = store.castToBoard()!;

      expect(stack.primary.scryfallInfo.name).toBe('Card 1');
      expect(stack.primary.id).not.toBe(shown.id);
      expect(useBattlefieldStore().stacks).toHaveLength(1);
    });

    it('centers the card on a board point', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      const { stack } = store.castToBoard({ x: 500, y: 400 })!;

      expect(useBattlefieldStore().stacks[0]!.id).toBe(stack.id);
      expect(stack.position).not.toEqual({ x: 0, y: 0 });
    });

    it('shows the next card', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      await store.castToBoard()!.next;

      expect(store.card?.scryfallInfo.name).toBe('Card 2');
      expect(shownNames()).toEqual(['Card 1', 'Card 2']);
    });

    it('does nothing without a card', () => {
      const store = useDiscordFetcherStore();

      expect(store.castToBoard()).toBeNull();
      expect(useBattlefieldStore().stacks).toHaveLength(0);
    });

    it('from a previous card, steps forward one rather than to a new card', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await store.next();
      await settle(store);
      store.prev();
      store.prev();

      await store.castToBoard()!.next;

      expect(store.card?.scryfallInfo.name).toBe('Card 2');
      expect(shownNames()).toEqual(['Card 1', 'Card 2', 'Card 3']);
    });

    it('leaves nothing shown when the next card cannot come', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);
      store.queue.splice(0);
      produce = () => ['Scryfall is down'];

      const result = await store.castToBoard()!.next;

      expect(result.success).toBe(false);
      expect(store.card).toBeNull();
    });
  });

  describe('prev and clear', () => {
    it('steps back through shown cards, stopping at the first', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await store.next();
      await settle(store);
      expect(store.canGoPrevious).toBe(true);

      store.prev();
      expect(store.card?.scryfallInfo.name).toBe('Card 2');
      store.prev();
      expect(store.card?.scryfallInfo.name).toBe('Card 1');
      expect(store.canGoPrevious).toBe(false);

      store.prev();
      expect(store.card?.scryfallInfo.name).toBe('Card 1');
    });

    it('a previous card keeps its text, for text cards', async () => {
      const text = {
        mana_cost: '{2}{G}',
        type_line: 'Creature — Ooze',
        oracle_text: 'Trample',
        power: '3',
        toughness: '3',
        card_faces: [{ name: 'Front', oracle_text: 'Front text' }],
      };
      produce = (n) =>
        namedCards(n).map((r) =>
          typeof r === 'string' ? r : { ...r, data: { ...r.data, ...text } },
        );
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await settle(store);

      store.prev();

      expect(store.card?.scryfallInfo).toMatchObject(text);
    });

    it('a previous card can still be cast', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      const first = store.card!;
      await store.next();
      await settle(store);

      store.prev();

      expect(store.card?.scryfallInfo.id).toBe(first.scryfallInfo.id);
      expect(store.card?.scryfallInfo.image_uris!.border_crop).toBe(
        first.scryfallInfo.image_uris!.border_crop,
      );
    });

    it('next after prev re-shows cards before taking a new one', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await settle(store);
      store.prev();

      await store.next();
      expect(store.card?.scryfallInfo.name).toBe('Card 2');
      await store.next();
      expect(store.card?.scryfallInfo.name).toBe('Card 3');
      expect(store.queue).toHaveLength(7);
    });

    it('hides the card on clear, and next shows the following unseen card', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      store.clearCard();
      expect(store.card).toBeNull();

      await store.next();
      expect(store.card?.scryfallInfo.name).toBe('Card 2');
    });

    it('prev after clear shows the previous card again', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await settle(store);
      store.clearCard();

      store.prev();

      expect(store.card?.scryfallInfo.name).toBe('Card 1');
    });
  });

  it('preloads the image of the next queued card', async () => {
    const created: { src: string }[] = [];
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        constructor() {
          created.push(this);
        }
      },
    );
    const store = useDiscordFetcherStore();

    await store.next();
    await settle(store);

    expect(created.map((img) => img.src)).toContain(
      store.queue[0]!.scryfallInfo.image_uris!.border_crop,
    );
  });

  // #42
  it('preloads no images when card images are off', async () => {
    const created: { src: string }[] = [];
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        constructor() {
          created.push(this);
        }
      },
    );
    useSettingsStore().setImagesEnabled(false);
    const store = useDiscordFetcherStore();

    await store.next();
    await settle(store);

    expect(created.filter((img) => img.src)).toEqual([]);
  });

  it('reset empties the queue and starts previous afresh, keeping the log', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await store.next();
    await settle(store);

    store.reset();

    expect(store.queue).toEqual([]);
    expect(store.card).toBeNull();
    expect(store.canGoPrevious).toBe(false);
    expect(shownNames()).toEqual(['Card 1', 'Card 2']);

    await store.next();
    await settle(store);
    expect(store.canGoPrevious).toBe(false);
  });

  // #162: a background top-up kept filling the queue after New game.
  describe('reset during a fetch', () => {
    /** The next fetch yields one card, then waits for `release` for the rest. */
    function pauseAfterFirstCard() {
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      fetchMany.mockImplementationOnce(async function* (n: number) {
        const [first, ...rest] = namedCards(n);
        yield first!;
        await gate;
        yield* rest;
      });
      return () => release();
    }

    it("doesn't put the old fetch's cards in the new game's queue", async () => {
      const store = useDiscordFetcherStore();
      const release = pauseAfterFirstCard();
      const fetching = store.fetchCards(5);
      await vi.waitFor(() => expect(store.queue).toHaveLength(1));

      store.reset();
      release();
      await fetching;

      expect(store.queue).toEqual([]);
      expect(store.fetchingCards).toBe(false);
    });

    it('starts a fresh request for the new game', async () => {
      const store = useDiscordFetcherStore();
      const release = pauseAfterFirstCard();
      const old = store.fetchCards(5);
      await vi.waitFor(() => expect(store.queue).toHaveLength(1));

      store.reset();
      const fresh = store.fetchCards(2);
      await fresh;
      expect(store.fetchingCards).toBe(false);
      release();
      await old;

      expect(fetchMany).toHaveBeenCalledTimes(2);
      expect(store.queue).toHaveLength(2);
      expect(store.fetchingCards).toBe(false);
    });

    // #289: a request waiting out a 429 cooldown went out 30s later anyway.
    it("aborts the old fetch's requests", async () => {
      const store = useDiscordFetcherStore();
      pauseAfterFirstCard();
      void store.fetchCards(5);
      await vi.waitFor(() => expect(store.queue).toHaveLength(1));
      const signal = fetchMany.mock.calls[0]![1];

      expect(signal?.aborted).toBe(false);
      store.reset();

      expect(signal?.aborted).toBe(true);
    });

    it('shows nothing from a next() that was waiting at the reset', async () => {
      const store = useDiscordFetcherStore();
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      fetchMany.mockImplementationOnce(async function* () {
        await gate;
        yield { data: makeScryfallCard({ name: 'Old' }), date: new Date() };
      });

      const shown = store.next();
      store.reset();
      release();

      expect(await shown).toEqual({ success: true });
      expect(store.card).toBeNull();
      expect(shownNames()).toEqual([]);
    });
  });

  // #162: the previous card was rebuilt, with a new ID, on every log event.
  it('keeps a previous card the same object as the log grows', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await store.next();
    await settle(store);
    store.prev();
    const before = store.card;

    useEventLogStore().record('boardCleared', {});

    expect(store.card).toBe(before);
  });

  describe('offline (#169)', () => {
    /** Sets what navigator.onLine says and tells the page, as browsers do. */
    function setOnline(online: boolean) {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);
      window.dispatchEvent(new Event(online ? 'online' : 'offline'));
    }

    it('says it is offline instead of fetching when nothing is queued', async () => {
      setOnline(false);
      const store = useDiscordFetcherStore();

      const result = await store.next();

      expect(result).toEqual({ success: false, error: OFFLINE_MESSAGE });
      expect(store.nextNeedsNetwork).toBe(true);
      expect(fetchMany).not.toHaveBeenCalled();
    });

    it('still shows queued cards, without topping up', async () => {
      const store = useDiscordFetcherStore();
      useSettingsStore().fetchCardCount = 2;
      await store.next();
      await settle(store);
      const fetches = fetchMany.mock.calls.length;
      setOnline(false);

      await store.next();

      expect(store.card?.scryfallInfo.name).toBe('Card 2');
      expect(fetchMany).toHaveBeenCalledTimes(fetches);
    });

    it('tops the queue up when the connection comes back', async () => {
      setOnline(false);
      const store = useDiscordFetcherStore();
      await nextTick();

      setOnline(true);
      await nextTick();
      await settle(store);

      expect(fetchMany).toHaveBeenCalled();
      expect(store.queue.length).toBeGreaterThan(0);
      expect(store.nextNeedsNetwork).toBe(false);
    });
  });

  describe('persistence', () => {
    it('keeps the shown card, the queue and the place in history over a reload', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await store.next();
      await settle(store);
      store.prev();
      await nextTick();
      flushSaves();

      setActivePinia(createPinia());
      const reloaded = useDiscordFetcherStore();

      expect(reloaded.card?.scryfallInfo.name).toBe('Card 1');
      expect(reloaded.queue).toHaveLength(8);
      await reloaded.next();
      expect(reloaded.card?.scryfallInfo.name).toBe('Card 2');
    });

    it('keeps loaded Scryfall data out of Vue reactivity', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);
      flushSaves();

      setActivePinia(createPinia());
      const reloaded = useDiscordFetcherStore();

      expect(isReactive(reloaded.card!.scryfallInfo)).toBe(false);
      expect(isReactive(reloaded.queue[0]!.scryfallInfo)).toBe(false);
    });

    // #105: cards are replaced, never changed in place, so a shallow ref will do.
    it('holds On-deck cards without deep reactivity', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);

      expect(isReactive(store.card)).toBe(false);
      expect(isReactive(store.queue[0])).toBe(false);
    });

    it('saves cards queued in the background', async () => {
      const store = useDiscordFetcherStore();
      await store.next();
      await settle(store);
      await nextTick();
      flushSaves();

      setActivePinia(createPinia());
      expect(useDiscordFetcherStore().queue).toHaveLength(9);
    });

    // #154
    it('drops malformed saved cards and keeps the rest', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const good = makeCard({ name: 'Good' });
      localStorage.setItem(
        STORAGE_KEY,
        stringify({
          version: 1,
          queue: [{ id: 'no data' }, good],
          current: { id: 3 },
        }),
      );

      const store = useDiscordFetcherStore();

      expect(store.queue.map((c) => c.scryfallInfo.name)).toEqual(['Good']);
      expect(store.card).toBeNull();
    });

    it('ignores a save of another version', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      localStorage.setItem(
        STORAGE_KEY,
        stringify({ version: 99, queue: [makeCard()] }),
      );

      expect(useDiscordFetcherStore().queue).toEqual([]);
    });
  });
});

describe('setQueue (#268)', () => {
  beforeEach(() => {
    produce = namedCards;
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
  });

  it('replaces the queue, and Next card takes from it', async () => {
    const store = useDiscordFetcherStore();
    store.setQueue([makeCard({ name: 'Picked' }), makeCard({ name: 'Then' })]);

    await store.next();

    expect(store.card?.scryfallInfo.name).toBe('Picked');
    expect(store.queue[0]?.scryfallInfo.name).toBe('Then');
  });

  it('saves the queue it was given', async () => {
    const store = useDiscordFetcherStore();
    store.setQueue([makeCard({ name: 'Picked' })]);
    await nextTick();
    flushSaves();

    expect(localStorage.getItem(STORAGE_KEY)).toContain('Picked');
  });
});

// #271: the Adventure of an adventure card.
describe('casting a spell half', () => {
  const SPELL = { flipped: false, turned: false, spell: true };

  beforeEach(() => {
    produce = (n) =>
      Array.from({ length: n }, () => ({
        data: makeScryfallCard({
          name: 'Bonecrusher Giant // Stomp',
          layout: 'adventure',
          card_faces: [
            { name: 'Bonecrusher Giant', type_line: 'Creature — Giant' },
            { name: 'Stomp', type_line: 'Instant — Adventure' },
          ],
        }),
        date: new Date(),
      }));
  });

  it('logs which half went to the graveyard', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await settle(store);

    await store.castToGraveyard(SPELL);

    const cast = useEventLogStore().entries.find((e) => e.type === 'cast')!;
    expect(cast).toMatchObject({ toGraveyard: true, half: 'Stomp' });
  });

  it('logs no half for the permanent', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await settle(store);

    await store.castToGraveyard();

    const cast = useEventLogStore().entries.find((e) => e.type === 'cast')!;
    expect(cast).not.toHaveProperty('half');
  });

  it('puts an Adventure cast to the board on its adventure, logged', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await settle(store);

    const { stack } = store.castToBoard(undefined, SPELL)!;

    expect(stack.primary.presence).toBe('adventure');
    const cast = useEventLogStore().entries.find((e) => e.type === 'cast')!;
    expect(cast).toMatchObject({ half: 'Stomp' });
  });
});

describe('the tour demo card (#110)', () => {
  beforeEach(() => {
    fetchedSoFar = 0;
    produce = namedCards;
    fetchMany.mockClear();
  });

  it('shows the demo card without logging or fetching it', () => {
    const store = useDiscordFetcherStore();

    store.showDemo(makeCard({ name: 'Demo' }));

    expect(store.card?.scryfallInfo.name).toBe('Demo');
    expect(shownNames()).toEqual([]);
    expect(fetchMany).not.toHaveBeenCalled();
  });

  it('puts back what it showed before: nothing', () => {
    const store = useDiscordFetcherStore();
    store.showDemo(makeCard({ name: 'Demo' }));

    store.endDemo();

    expect(store.card).toBeNull();
  });

  it('puts back what it showed before: a card stepped back to', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await store.next();
    await settle(store);
    store.prev();
    expect(store.card?.scryfallInfo.name).toBe('Card 1');

    store.showDemo(makeCard({ name: 'Demo' }));
    store.endDemo();

    expect(store.card?.scryfallInfo.name).toBe('Card 1');
    expect(store.canGoPrevious).toBe(false);
  });

  it('puts back a cleared card, still cleared', async () => {
    const store = useDiscordFetcherStore();
    await store.next();
    await settle(store);
    store.clearCard();

    store.showDemo(makeCard({ name: 'Demo' }));
    store.endDemo();

    expect(store.card).toBeNull();
    await store.next();
    expect(store.card?.scryfallInfo.name).toBe('Card 2');
  });

  it('casting it puts back what was shown instead of showing the next card', async () => {
    const store = useDiscordFetcherStore();
    store.showDemo(makeCard({ name: 'Demo' }));

    const result = store.castToBoard();

    expect(result?.stack.primary.scryfallInfo.name).toBe('Demo');
    expect(await result?.next).toEqual({ success: true });
    expect(store.card).toBeNull();
    expect(fetchMany).not.toHaveBeenCalled();
    expect(shownNames()).toEqual([]);
  });

  it('saves what was shown before, not the demo card', async () => {
    const store = useDiscordFetcherStore();
    store.showDemo(makeCard({ name: 'Demo' }));
    await nextTick();
    flushSaves();

    expect(localStorage.getItem(STORAGE_KEY) ?? '').not.toContain('Demo');
  });

  it('a reset forgets the demo, so ending it later changes nothing', () => {
    const store = useDiscordFetcherStore();
    store.showDemo(makeCard({ name: 'Demo' }));
    store.reset();
    store.setQueue([makeCard({ name: 'After' })]);

    store.endDemo();

    expect(store.card).toBeNull();
    expect(store.queue.map((c) => c.scryfallInfo.name)).toEqual(['After']);
  });
});
