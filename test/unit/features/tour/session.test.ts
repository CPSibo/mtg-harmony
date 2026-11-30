import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises } from '@vue/test-utils';
import { nextTick } from 'vue';
import { flushSaves } from '~/composables/useLocalStorage';
import { appMenu } from '~/components/layout/appMenu';
import { boardHandle } from '~/components/playArea/boardHandle';
import { forcedHover } from '~/components/playArea/forcedHover';
import { useBattlefieldStore } from '~/features/battlefield';
import { onDeckOpen, useDiscordFetcherStore } from '~/features/discordFetcher';
import { useEventLogStore } from '~/features/eventLog';
import { useTourStore } from '~/features/tour';
import { fetchDemoCards } from '~/features/tour/demo';
import { useTourSession } from '~/features/tour/session';
import { TOUR_STEPS, type TourStepId } from '~/features/tour/steps';
import type { BoardCard } from '~/types/PlayArea';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';
import { putOnBoard } from '../../fixtures/board';

vi.mock('~/features/tour/demo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/features/tour/demo')>()),
  fetchDemoCards: vi.fn(),
}));

// The attach slide: resolved at once unless a test holds it.
const playMoveAnimation = vi.fn(async (..._args: unknown[]) => {});
vi.mock('~/features/castAnimation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/features/castAnimation')>()),
  measureCards: (ids: readonly string[]) =>
    new Map(ids.map((id) => [id, { x: 0, y: 0, width: 1, height: 1 }])),
  playMoveAnimation: (...args: unknown[]) => playMoveAnimation(...args),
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

const STUDENT = 'Jeskai Student';
const SWORD = 'Excalibur, Sword of Eden';

/** A stand-in for the board's handle: its details window and its view. */
function fakeBoard() {
  const state = {
    details: null as BoardCard | null,
    view: { x: 0, y: 0, scale: 1.5 },
  };
  const handle = {
    showDetails: vi.fn((card: BoardCard) => {
      state.details = card;
    }),
    closeDetails: vi.fn(() => {
      state.details = null;
    }),
    detailsOpen: () => !!state.details,
    view: () => ({ ...state.view }),
    glideTo: vi.fn(),
  };
  boardHandle.value = handle;
  return { state, handle };
}

function fakeMenu() {
  let open = false;
  const menu = {
    open: vi.fn(() => {
      open = true;
    }),
    close: vi.fn(() => {
      open = false;
    }),
    isOpen: () => open,
  };
  appMenu.value = menu;
  return menu;
}

/** Each stack as its primary's name, then its attachments' names. */
const layout = () =>
  useBattlefieldStore().stacks.map((s) => [
    s.primary.scryfallInfo.name,
    ...[...s.attachments].map((c) => c.scryfallInfo.name),
  ]);

const cardNamed = (name: string) =>
  useBattlefieldStore()
    .stacks.flatMap((s) => [s.primary, ...s.attachments])
    .find((c) => c.scryfallInfo.name === name);

async function startedSession() {
  const session = useTourSession();
  await session.start();
  return session;
}

/** A session moved on to `id`. */
async function sessionAt(id: TourStepId) {
  const session = await startedSession();
  while (session.step.value !== id) {
    session.next();
    await flushPromises();
  }
  return session;
}

describe('tour session (#110)', () => {
  beforeEach(() => {
    vi.mocked(fetchDemoCards).mockReset();
    vi.mocked(fetchDemoCards).mockResolvedValue({
      student: makeScryfallCard({ name: STUDENT }),
      sword: makeScryfallCard({ name: SWORD }),
    });
    toastAdd.mockClear();
    playMoveAnimation.mockReset();
    playMoveAnimation.mockResolvedValue(undefined);
    fetchMany.mockClear();
    onDeckOpen.value = false;
    forcedHover.value = null;
    appMenu.value = null;
    boardHandle.value = null;
  });

  it('has nine steps, each pressing the button it points at', () => {
    expect(TOUR_STEPS.map((s) => s.id)).toEqual([
      'onDeckButton',
      'cast',
      'board',
      'cardButtons',
      'detailsButton',
      'details',
      'attach',
      'menuButton',
      'menu',
    ]);
  });

  it('starts at the On-deck button, the demo card waiting inside', async () => {
    const session = await startedSession();

    expect(session.step.value).toBe('onDeckButton');
    expect(onDeckOpen.value).toBe(false);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe(STUDENT);
  });

  it('opens On-deck on Next', async () => {
    await sessionAt('cast');
    expect(onDeckOpen.value).toBe(true);
    expect(layout()).toEqual([]);
  });

  it('casts the student on Next, and On-deck goes back as it was', async () => {
    const log = useEventLogStore();
    const before = log.entries.length;

    await sessionAt('board');

    expect(layout()).toEqual([[STUDENT]]);
    expect(useDiscordFetcherStore().card).toBeNull();
    expect(onDeckOpen.value).toBe(false);
    expect(fetchMany).not.toHaveBeenCalled();
    expect(log.entries.length).toBe(before);
    expect(useBattlefieldStore().canUndo).toBe(false);
  });

  it('casts the sword quietly and shows its buttons', async () => {
    const log = useEventLogStore();
    const before = log.entries.length;

    await sessionAt('cardButtons');

    expect(layout()).toEqual([[STUDENT], [SWORD]]);
    expect(forcedHover.value).toBe(cardNamed(SWORD)!.id);
    expect(log.entries.length).toBe(before);
    expect(useBattlefieldStore().canUndo).toBe(false);
  });

  it('keeps the buttons showing to point at Card details', async () => {
    const { state } = fakeBoard();

    await sessionAt('detailsButton');

    expect(forcedHover.value).toBe(cardNamed(SWORD)!.id);
    expect(state.details).toBeNull();
  });

  it("opens the sword's details on Next", async () => {
    const { handle } = fakeBoard();

    await sessionAt('details');

    expect(handle.showDetails).toHaveBeenCalledOnce();
    expect(handle.showDetails.mock.calls[0]![0].scryfallInfo.name).toBe(SWORD);
    expect(forcedHover.value).toBeNull();
  });

  it('starts attaching the sword on Next, closing the details', async () => {
    const { state } = fakeBoard();
    const board = useBattlefieldStore();

    await sessionAt('attach');

    expect(state.details).toBeNull();
    expect(board.isAttaching).toBe(true);
    expect(board.cardToAttachId).toBe(cardNamed(SWORD)!.id);
    expect(forcedHover.value).toBe(cardNamed(STUDENT)!.id);
  });

  it('attaches the sword to the student on Next, leaving no trace', async () => {
    fakeBoard();
    const log = useEventLogStore();
    const board = useBattlefieldStore();
    const before = log.entries.length;

    await sessionAt('menuButton');

    expect(layout()).toEqual([[STUDENT, SWORD]]);
    expect(board.isAttaching).toBe(false);
    expect(forcedHover.value).toBeNull();
    expect(log.entries.length).toBe(before);
    expect(board.canUndo).toBe(false);
  });

  it('slides the sword onto the student, busy until it lands', async () => {
    fakeBoard();
    let land!: () => void;
    playMoveAnimation.mockReturnValue(
      new Promise<void>((resolve) => (land = resolve)),
    );
    const session = await sessionAt('attach');

    session.next();
    await flushPromises();

    expect(session.step.value).toBe('menuButton');
    expect(layout()).toEqual([[STUDENT, SWORD]]);
    expect(playMoveAnimation).toHaveBeenCalledWith(
      expect.any(Map),
      cardNamed(STUDENT)!.id,
      true,
    );
    expect(session.busy.value).toBe(true);
    // Next and Back wait for it.
    session.next();
    session.back();
    expect(session.step.value).toBe('menuButton');

    land();
    await flushPromises();
    expect(session.busy.value).toBe(false);
  });

  it('opens the menu on its last step', async () => {
    fakeBoard();
    const menu = fakeMenu();

    await sessionAt('menu');

    expect(menu.open).toHaveBeenCalledOnce();
  });

  it('goes back step by step, undoing each', async () => {
    const { state } = fakeBoard();
    const menu = fakeMenu();
    const board = useBattlefieldStore();
    const session = await sessionAt('menu');

    session.back();
    expect(session.step.value).toBe('menuButton');
    expect(menu.isOpen()).toBe(false);

    session.back();
    expect(session.step.value).toBe('attach');
    expect(layout()).toEqual([[STUDENT], [SWORD]]);
    expect(board.isAttaching).toBe(true);

    session.back();
    expect(session.step.value).toBe('details');
    expect(board.isAttaching).toBe(false);
    expect(state.details?.scryfallInfo.name).toBe(SWORD);

    session.back();
    expect(session.step.value).toBe('detailsButton');
    expect(state.details).toBeNull();

    session.back();
    expect(session.step.value).toBe('cardButtons');
    expect(state.details).toBeNull();
    expect(forcedHover.value).toBe(cardNamed(SWORD)!.id);

    session.back();
    expect(session.step.value).toBe('board');
    expect(layout()).toEqual([[STUDENT]]);
    expect(forcedHover.value).toBeNull();

    session.back();
    expect(session.step.value).toBe('cast');
    expect(layout()).toEqual([]);
    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toBe(STUDENT);
    expect(onDeckOpen.value).toBe(true);

    session.back();
    expect(session.step.value).toBe('onDeckButton');
    expect(onDeckOpen.value).toBe(false);
    expect(board.canUndo).toBe(false);
  });

  it('finishing puts everything back and marks the tour seen', async () => {
    const tour = useTourStore();
    tour.start();
    const { state } = fakeBoard();
    const menu = fakeMenu();
    const log = useEventLogStore();
    const board = useBattlefieldStore();
    const before = log.entries.length;
    const session = await sessionAt('menu');

    session.next();

    expect(session.step.value).toBeNull();
    expect(menu.isOpen()).toBe(false);
    expect(state.details).toBeNull();
    expect(layout()).toEqual([]);
    expect(log.entries.length).toBe(before);
    expect(board.canUndo).toBe(false);
    expect(onDeckOpen.value).toBe(false);
    expect(tour.seen).toBe(true);
    expect(tour.running).toBe(false);
    expect(toastAdd).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Tour over' }),
    );
  });

  it('ends quietly when told to, as when Reset app takes it down', async () => {
    fakeBoard();
    const session = await sessionAt('board');

    session.finish({ quiet: true });

    expect(layout()).toEqual([]);
    expect(toastAdd).not.toHaveBeenCalled();
  });

  it('skipping mid-attach cleans up the same way', async () => {
    const { state } = fakeBoard();
    const board = useBattlefieldStore();
    const session = await sessionAt('attach');

    session.finish();

    expect(layout()).toEqual([]);
    expect(board.isAttaching).toBe(false);
    expect(state.details).toBeNull();
    expect(forcedHover.value).toBeNull();
    expect(useDiscordFetcherStore().card).toBeNull();
    expect(useTourStore().seen).toBe(true);
  });

  it('slides the view back to where it was if it moved', async () => {
    const { state, handle } = fakeBoard();
    const session = await sessionAt('board');
    state.view = { x: -300, y: 120, scale: 0.8 };

    session.finish();

    expect(handle.glideTo).toHaveBeenCalledWith({ x: 0, y: 0, scale: 1.5 });
  });

  it("leaves the view alone if it didn't move", async () => {
    const { handle } = fakeBoard();
    const session = await sessionAt('board');

    session.finish();

    expect(handle.glideTo).not.toHaveBeenCalled();
  });

  it("puts back the card On-deck showed, and keeps the game's board and undo", async () => {
    const fetcher = useDiscordFetcherStore();
    const board = useBattlefieldStore();
    fetcher.setQueue([makeCard({ name: 'Shown before' })]);
    await fetcher.next();
    board.castCard(makeScryfallCard({ name: 'Already here' }));
    onDeckOpen.value = true;
    fakeBoard();

    const session = await sessionAt('menuButton');
    expect(fetcher.card?.scryfallInfo.name).toBe('Shown before');

    session.finish();

    expect(fetcher.card?.scryfallInfo.name).toBe('Shown before');
    expect(layout()).toEqual([['Already here']]);
    expect(board.canUndo).toBe(true);
    // On-deck was open before the tour, so it's open again.
    expect(onDeckOpen.value).toBe(true);
  });

  it('never saves the demo cards, in On-deck or on the board', async () => {
    fakeBoard();
    putOnBoard(useBattlefieldStore(), makeCard({ name: 'Mine' }));
    const session = await startedSession();

    for (;;) {
      await nextTick();
      flushSaves();
      const saved =
        (localStorage.getItem('mtg-harmony_battlefield') ?? '') +
        (localStorage.getItem('mtg-harmony_discordFetcher') ?? '');
      expect(saved, `at ${session.step.value}`).not.toContain(STUDENT);
      expect(saved, `at ${session.step.value}`).not.toContain(SWORD);
      if (session.step.value === 'menu') break;
      session.next();
      await flushPromises();
    }
    expect(localStorage.getItem('mtg-harmony_battlefield')).toContain('Mine');
  });

  it("doesn't start without the demo cards, and says so", async () => {
    const tour = useTourStore();
    tour.start();
    vi.mocked(fetchDemoCards).mockRejectedValue(new Error('offline'));
    const session = useTourSession();

    expect(await session.start()).toBe(false);

    expect(session.step.value).toBeNull();
    expect(toastAdd).toHaveBeenCalledOnce();
    expect(tour.running).toBe(false);
    expect(tour.seen).toBe(false);
    expect(useDiscordFetcherStore().card).toBeNull();
  });
});
