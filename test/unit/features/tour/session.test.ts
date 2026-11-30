import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { flushSaves } from '~/composables/useLocalStorage';
import { appMenu } from '~/components/layout/appMenu';
import { useBattlefieldStore } from '~/features/battlefield';
import { onDeckOpen, useDiscordFetcherStore } from '~/features/discordFetcher';
import { useEventLogStore } from '~/features/eventLog';
import { useTourStore } from '~/features/tour';
import { fetchDemoCard } from '~/features/tour/demo';
import { useTourSession } from '~/features/tour/session';
import { TOUR_STEPS } from '~/features/tour/steps';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';
import { putOnBoard } from '../../fixtures/board';

vi.mock('~/features/tour/demo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/features/tour/demo')>()),
  fetchDemoCard: vi.fn(),
}));

const toastAdd = vi.fn();
vi.mock('~/composables/useToast', () => ({
  useToast: () => ({ add: toastAdd }),
}));

// On-deck never fetches here: the tour mustn't need it to.
const fetchMany = vi.fn(async function* () {});
vi.mock('~/composables/useScryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/useScryfall')>()),
  useScryfall: () => ({ fetch: vi.fn(), fetchMany }),
}));

const DEMO = 'Jeskai Student';

const names = () =>
  useBattlefieldStore().stacks.map((s) => s.primary.scryfallInfo.name);

describe('tour session (#110)', () => {
  beforeEach(() => {
    vi.mocked(fetchDemoCard).mockReset();
    vi.mocked(fetchDemoCard).mockResolvedValue(
      makeScryfallCard({ name: DEMO }),
    );
    toastAdd.mockClear();
    fetchMany.mockClear();
    onDeckOpen.value = false;
    appMenu.value = null;
  });

  it('steps through On-deck, the board, the card and the menu', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual([
      'onDeck',
      'board',
      'card',
      'menu',
    ]);
  });

  it('starts on On-deck, showing the demo card', async () => {
    useTourStore().start();
    const session = useTourSession();

    expect(await session.start()).toBe(true);

    expect(session.step.value).toBe('onDeck');
    expect(onDeckOpen.value).toBe(true);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe(DEMO);
  });

  it('casts the demo card on Next, and On-deck goes back as it was', async () => {
    const session = useTourSession();
    await session.start();

    session.next();

    expect(session.step.value).toBe('board');
    expect(names()).toEqual([DEMO]);
    expect(session.demoStackId.value).toBe(useBattlefieldStore().stacks[0]!.id);
    // Nothing was showing before, so nothing is now, and nothing was fetched.
    expect(useDiscordFetcherStore().card).toBeNull();
    expect(fetchMany).not.toHaveBeenCalled();
  });

  it('leaves no trace of the cast in the log or undo', async () => {
    const log = useEventLogStore();
    const board = useBattlefieldStore();
    const before = log.entries.length;
    const session = useTourSession();
    await session.start();

    session.next();

    expect(log.entries.length).toBe(before);
    expect(board.canUndo).toBe(false);
  });

  it('takes the card back to On-deck on Back from the board', async () => {
    const session = useTourSession();
    await session.start();
    session.next();

    session.back();

    expect(session.step.value).toBe('onDeck');
    expect(names()).toEqual([]);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe(DEMO);
    expect(onDeckOpen.value).toBe(true);
  });

  it('opens the menu on its step, and closes it going back', async () => {
    const open = vi.fn();
    const close = vi.fn();
    appMenu.value = { open, close, isOpen: () => false };
    const session = useTourSession();
    await session.start();
    session.next();
    session.next();
    expect(session.step.value).toBe('card');

    session.next();
    expect(session.step.value).toBe('menu');
    expect(open).toHaveBeenCalledOnce();

    session.back();
    expect(session.step.value).toBe('card');
    expect(close).toHaveBeenCalledOnce();
  });

  it('finishing removes the demo card without a trace and marks the tour seen', async () => {
    const tour = useTourStore();
    tour.start();
    const log = useEventLogStore();
    const board = useBattlefieldStore();
    const before = log.entries.length;
    const close = vi.fn();
    appMenu.value = { open: vi.fn(), close, isOpen: () => false };
    const session = useTourSession();
    await session.start();
    for (let i = 0; i < TOUR_STEPS.length - 1; i++) session.next();

    session.next();

    expect(session.step.value).toBeNull();
    expect(close).toHaveBeenCalled();
    expect(names()).toEqual([]);
    expect(log.entries.length).toBe(before);
    expect(board.canUndo).toBe(false);
    expect(onDeckOpen.value).toBe(false);
    expect(tour.seen).toBe(true);
    expect(tour.running).toBe(false);
  });

  it('skipping mid-way cleans up the same way', async () => {
    const tour = useTourStore();
    const session = useTourSession();
    await session.start();
    session.next();

    session.finish();

    expect(names()).toEqual([]);
    expect(useDiscordFetcherStore().card).toBeNull();
    expect(tour.seen).toBe(true);
  });

  it("puts back the card On-deck showed, and keeps the game's board and undo", async () => {
    const fetcher = useDiscordFetcherStore();
    const board = useBattlefieldStore();
    fetcher.setQueue([makeCard({ name: 'Shown before' })]);
    await fetcher.next();
    board.castCard(makeScryfallCard({ name: 'Already here' }));
    onDeckOpen.value = true;

    const session = useTourSession();
    await session.start();
    session.next();
    expect(fetcher.card?.scryfallInfo.name).toBe('Shown before');

    session.finish();

    expect(fetcher.card?.scryfallInfo.name).toBe('Shown before');
    expect(names()).toEqual(['Already here']);
    expect(board.canUndo).toBe(true);
    // On-deck was open before the tour, so it stays open.
    expect(onDeckOpen.value).toBe(true);
  });

  it('never saves the demo card, in On-deck or on the board', async () => {
    const board = useBattlefieldStore();
    putOnBoard(board, makeCard({ name: 'Mine' }));
    const session = useTourSession();
    await session.start();
    await nextTick();
    flushSaves();
    expect(
      localStorage.getItem('mtg-harmony_discordFetcher') ?? '',
    ).not.toContain(DEMO);

    session.next();
    await nextTick();
    flushSaves();

    const saved = localStorage.getItem('mtg-harmony_battlefield') ?? '';
    expect(saved).toContain('Mine');
    expect(saved).not.toContain(DEMO);
  });

  it("doesn't start without the demo card, and says so", async () => {
    const tour = useTourStore();
    tour.start();
    vi.mocked(fetchDemoCard).mockRejectedValue(new Error('offline'));
    const session = useTourSession();

    expect(await session.start()).toBe(false);

    expect(session.step.value).toBeNull();
    expect(toastAdd).toHaveBeenCalledOnce();
    expect(tour.running).toBe(false);
    expect(tour.seen).toBe(false);
    expect(useDiscordFetcherStore().card).toBeNull();
  });
});
