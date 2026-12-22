import { describe, expect, it, vi } from 'vitest';
import { useReset } from '~/composables/useReset';
import { useBattlefieldStore } from '~/features/battlefield';
import { useEventLogStore } from '~/features/eventLog';
import { useTourStore } from '~/features/tour';
import { useInputModeStore } from '~/stores/inputMode';
import { useSettingsStore } from '~/stores/settings';
import { makeScryfallCard } from '../fixtures/cards';

const toastAdd = vi.fn();
vi.mock('~/composables/useToast', () => ({
  useToast: () => ({ add: toastAdd }),
}));

function markers() {
  return useEventLogStore()
    .entries.filter((e) => e.type === 'gameMarker')
    .map((e) => ('reason' in e ? e.reason : ''));
}

describe('useReset', () => {
  it('new game starts one new game, with one toast', () => {
    const log = useEventLogStore();
    const before = log.gameId;
    toastAdd.mockClear();

    useReset().newGame();

    expect(markers()).toEqual(['newGame']);
    expect(log.gameId).not.toBe(before);
    expect(toastAdd).toHaveBeenCalledOnce();
  });

  it('clear board clears the board and logs it, in the same game', () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard());
    const log = useEventLogStore();
    const before = log.gameId;
    toastAdd.mockClear();

    useReset().clearBoard();

    expect(board.stacks).toEqual([]);
    expect(log.entries.at(-1)?.type).toBe('boardCleared');
    expect(markers()).toEqual([]);
    expect(log.gameId).toBe(before);
    expect(toastAdd).toHaveBeenCalledOnce();
  });

  // #340: snapping is a setting, not part of a game.
  it('only reset app turns grid snapping off', () => {
    const board = useBattlefieldStore();
    board.snapScale = 25;
    useReset().clearBoard();
    useReset().newGame();
    expect(board.snapScale).toBe(25);

    useReset().resetAppData();
    expect(board.snapScale).toBe(0);
  });

  // The view doesn't move, so what's saved as its center mustn't either.
  it('no reset loses the center of the view (#340)', () => {
    const board = useBattlefieldStore();
    board.setCenter({ x: 700, y: 800 });
    useReset().clearBoard();
    useReset().newGame();
    useReset().resetAppData();
    expect(board.center).toEqual({ x: 700, y: 800 });
  });

  it('reset app resets settings and empties the log, with one toast', () => {
    const settings = useSettingsStore();
    settings.imagesEnabled = !settings.imagesEnabled;
    const changed = settings.imagesEnabled;
    const log = useEventLogStore();
    useBattlefieldStore().castCard(makeScryfallCard());
    const before = log.gameId;
    toastAdd.mockClear();

    useReset().resetAppData();

    expect(settings.imagesEnabled).not.toBe(changed);
    expect(useBattlefieldStore().stacks).toEqual([]);
    expect(log.entries).toEqual([]);
    expect(log.gameId).not.toBe(before);
    expect(toastAdd).toHaveBeenCalledOnce();
  });

  it('reset app forgets the tour was seen (#110)', () => {
    const tour = useTourStore();
    tour.markSeen();

    useReset().resetAppData();

    expect(tour.seen).toBe(false);
  });

  // #159: back to a fresh install, so the input mode is guessed again.
  it('reset app forgets the input mode and guesses it from the device', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q === '(pointer: coarse)',
    }));
    const inputMode = useInputModeStore();
    window.dispatchEvent(
      new PointerEvent('pointerdown', { pointerType: 'mouse' }),
    );
    expect(inputMode.inputMode).toBe('cursor');

    useReset().resetAppData();

    expect(inputMode.inputMode).toBe('touch');
    vi.unstubAllGlobals();
  });

  it('a new game from the idle prompt says so', () => {
    useReset().newGame('idlePrompt');

    expect(markers()).toEqual(['idlePrompt']);
  });

  // #215: undo never reaches back into another game.
  it('new game and reset app forget what could be undone', () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard());
    useReset().newGame();
    expect(board.canUndo).toBe(false);

    board.castCard(makeScryfallCard());
    useReset().resetAppData();
    expect(board.canUndo).toBe(false);
  });

  // #215: Clear board is a step of its own, offered back on its toast.
  it('clear board can be undone, from its toast', () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard());
    toastAdd.mockClear();

    useReset().clearBoard();
    const { actions } = toastAdd.mock.calls[0]![0];
    actions[0].onClick();

    expect(board.stacks).toHaveLength(1);
  });
});
