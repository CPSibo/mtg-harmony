import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick, shallowRef } from 'vue';
import BoardCard from '~/components/playArea/BoardCard.vue';
import { BADGES_HELD } from '~/components/playArea/badgesHeld';
import { EDIT_CUSTOM_PT } from '~/components/playArea/customPtEditor';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { useInputModeStore } from '~/stores/inputMode';
import { putOnBoard } from '../../fixtures/board';
import { makeScryfallCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

/** A 2/3 on the board, with custom P/T on. */
function boardCreature(power = '2') {
  const board = useBattlefieldStore();
  const card = putOnBoard(
    board,
    createBoardCard(makeScryfallCard({ power, toughness: '3' })),
  ).primary;
  board.toggleCustomPt(card);
  return card;
}

function mountCard(card = boardCreature(), editPt = vi.fn()) {
  mountInApp(BoardCard, {
    props: { card },
    global: {
      provide: {
        [BADGES_HELD]: shallowRef(null),
        [EDIT_CUSTOM_PT]: editPt,
      },
    },
  });
  return { card, editPt };
}

const box = () => document.querySelector('.custom-pt');
const part = (label: RegExp) =>
  [
    ...document.querySelectorAll<HTMLButtonElement>('.custom-pt-pill button'),
  ].find((b) => label.test(b.getAttribute('aria-label') ?? ''))!;

describe('BoardCard: custom P/T box', () => {
  afterEach(unmountAll);

  it('shows no box without custom P/T', () => {
    const board = useBattlefieldStore();
    const card = putOnBoard(board, createBoardCard(makeScryfallCard())).primary;
    mountCard(card);

    expect(box()).toBeNull();
  });

  it('shows power and toughness split by a slash', () => {
    mountCard();

    expect(box()?.textContent?.replace(/\s/g, '')).toBe('2/3');
  });

  describe('with a mouse', () => {
    it('adds one on a click and takes one on a right-click', async () => {
      useInputModeStore().inputMode = 'cursor';
      const { card } = mountCard();

      part(/^Power/).click();
      part(/^Toughness/).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
      await nextTick();

      expect(card.customPt).toEqual({ power: 3, toughness: 2 });
    });

    it('changes both from the slash', async () => {
      useInputModeStore().inputMode = 'cursor';
      const { card } = mountCard();

      part(/both$/).click();
      expect(card.customPt).toEqual({ power: 3, toughness: 4 });
      part(/both$/).dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      );
      expect(card.customPt).toEqual({ power: 2, toughness: 3 });
    });

    it('cancels the browser menu on a right-click', () => {
      useInputModeStore().inputMode = 'cursor';
      mountCard();
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
      });

      part(/^Power/).dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
    });

    it('says what a click does in each tooltip', () => {
      useInputModeStore().inputMode = 'cursor';
      mountCard(boardCreature('*'));

      expect(part(/^Toughness/).title).toBe(
        'Click: +1 toughness\nRight-click: −1 toughness',
      );
      expect(part(/both$/).title).toBe('Click: +1/+1\nRight-click: −1/−1');
      expect(part(/^Power/).title).toBe('Power is *: set it with the pencil');
    });

    it("doesn't open card details on a quick double click", () => {
      useInputModeStore().inputMode = 'cursor';
      mountCard();
      const opened = vi.fn();
      document
        .querySelector('.card-image')!
        .addEventListener('dblclick', opened);

      part(/^Power/).dispatchEvent(
        new MouseEvent('dblclick', { bubbles: true }),
      );

      expect(opened).not.toHaveBeenCalled();
    });
  });

  describe('on touch', () => {
    it('is one button that opens the window to set them', () => {
      useInputModeStore().inputMode = 'touch';
      const { card, editPt } = mountCard();

      const buttons = document.querySelectorAll('.custom-pt-pill button');
      expect(buttons).toHaveLength(1);
      (buttons[0] as HTMLButtonElement).click();

      expect(editPt).toHaveBeenCalledWith(card);
      expect(card.customPt).toEqual({ power: 2, toughness: 3 });
      expect((buttons[0] as HTMLButtonElement).title).toBe(
        'Tap to set power and toughness',
      );
    });
  });

  it('opens the window from the pencil beside it with a mouse', () => {
    useInputModeStore().inputMode = 'cursor';
    const { card, editPt } = mountCard();

    document
      .querySelector<HTMLButtonElement>(
        '.custom-pt-edit[aria-label="Set power and toughness"]',
      )!
      .click();

    expect(editPt).toHaveBeenCalledWith(card);
    expect(card.customPt).toEqual({ power: 2, toughness: 3 });
  });

  it('hides the pencil on touch, where the box itself opens the window', () => {
    useInputModeStore().inputMode = 'touch';
    mountCard();

    expect(document.querySelector('.custom-pt-edit')).toBeNull();
  });
});

// #281: a landscape card's image turns a quarter to read, so the box moves
// to the image corner that lands in the card's bottom right, turned upright.
describe('BoardCard: custom P/T on a landscape card (#281)', () => {
  afterEach(unmountAll);

  it('marks the box landscape on a battle, not on a creature', async () => {
    const board = useBattlefieldStore();
    const battle = putOnBoard(
      board,
      createBoardCard(makeScryfallCard({ type_line: 'Battle — Siege' })),
    ).primary;
    board.toggleCustomPt(battle);
    mountCard(battle);
    await nextTick();

    expect(box()?.classList.contains('landscape')).toBe(true);
  });

  it('leaves a portrait card alone', async () => {
    mountCard();
    await nextTick();

    expect(box()?.classList.contains('landscape')).toBe(false);
  });
});

// #272: a battle's defense shield sits in that same corner.
describe('BoardCard: custom P/T beside a defense shield (#272)', () => {
  afterEach(unmountAll);

  it('moves the box beside the shield while the battle has defense', async () => {
    const board = useBattlefieldStore();
    const battle = putOnBoard(
      board,
      createBoardCard(
        makeScryfallCard({ type_line: 'Battle — Siege', defense: '3' }),
      ),
    ).primary;
    board.toggleCustomPt(battle);
    mountCard(battle);
    await nextTick();

    expect(box()?.classList.contains('beside-defense')).toBe(true);
  });

  it('keeps the corner on a landscape card without defense', async () => {
    const board = useBattlefieldStore();
    const battle = putOnBoard(
      board,
      createBoardCard(makeScryfallCard({ type_line: 'Battle — Siege' })),
    ).primary;
    board.toggleCustomPt(battle);
    mountCard(battle);
    await nextTick();

    expect(box()?.classList.contains('beside-defense')).toBe(false);
  });
});
