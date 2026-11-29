import { describe, expect, it } from 'vitest';
import { useBattlefieldStore } from '~/features/battlefield';
import {
  MODIFIERS,
  OTHER_MODIFIERS,
  PT_COUNTERS,
  formatPtCounters,
  isModifierKey,
  ptCountersLabel,
} from '~/types/MtgConcepts';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';

/** A card on the board with `n` P/T counters (negative for -1/-1). */
function cardWith(n = 0) {
  const battlefield = useBattlefieldStore();
  const card = putOnBoard(battlefield, makeCard()).primary;
  if (n) battlefield.setModifierCount(card, PT_COUNTERS, n);
  return card;
}

describe('+1/+1 and -1/-1 counters as one offset (#263)', () => {
  it('is one modifier, kept out of the other modifiers', () => {
    expect(isModifierKey('minus-one')).toBe(false);
    expect(MODIFIERS.some((m) => m.key === PT_COUNTERS)).toBe(true);
    expect(OTHER_MODIFIERS.some((m) => (m.key as string) === PT_COUNTERS)).toBe(
      false,
    );
    expect(OTHER_MODIFIERS).toHaveLength(MODIFIERS.length - 1);
  });

  it('holds -1/-1 counters as a negative count', () => {
    const card = cardWith(-2);
    expect(card.modifiers.get(PT_COUNTERS)).toBe(-2);
  });

  it('cancels: two -1/-1 counters on four +1/+1 counters leave two', () => {
    const card = cardWith(4);
    useBattlefieldStore().changeModifier([card], PT_COUNTERS, -2);
    expect(card.modifiers.get(PT_COUNTERS)).toBe(2);
  });

  it('turns into -1/-1 counters past zero', () => {
    const card = cardWith(1);
    useBattlefieldStore().changeModifier([card], PT_COUNTERS, -3);
    expect(card.modifiers.get(PT_COUNTERS)).toBe(-2);
  });

  it('goes away at zero', () => {
    const card = cardWith(-2);
    useBattlefieldStore().changeModifier([card], PT_COUNTERS, 2);
    expect(card.modifiers.has(PT_COUNTERS)).toBe(false);
  });

  it('still stops other counters at zero', () => {
    const card = cardWith();
    useBattlefieldStore().changeModifier([card], 'loyalty', -1);
    expect(card.modifiers.has('loyalty')).toBe(false);
  });

  it('proliferates whichever kind the card has', () => {
    const plus = cardWith(2);
    const minus = cardWith(-2);
    useBattlefieldStore().proliferate([plus, minus]);
    expect(plus.modifiers.get(PT_COUNTERS)).toBe(3);
    expect(minus.modifiers.get(PT_COUNTERS)).toBe(-3);
  });

  it('is copied with counters, as the copy’s own', () => {
    const battlefield = useBattlefieldStore();
    const card = cardWith(-2);
    const copy = battlefield.copyCard(card, 'counters').primary;
    expect(copy.modifiers.get(PT_COUNTERS)).toBe(-2);
    battlefield.setModifierCount(copy, PT_COUNTERS, 5);
    expect(card.modifiers.get(PT_COUNTERS)).toBe(-2);
  });

  it('is cleared with the other modifiers', () => {
    const card = cardWith(-2);
    useBattlefieldStore().clearModifiers(card);
    expect(card.modifiers.size).toBe(0);
  });
});

describe('formatPtCounters (#263)', () => {
  it.each([
    [4, '+4/+4'],
    [1, '+1/+1'],
    [-2, '-2/-2'],
    [0, ''],
  ])('%i → "%s"', (n, expected) => {
    expect(formatPtCounters(n)).toBe(expected);
  });
});

describe('ptCountersLabel (#263)', () => {
  it.each([
    [4, '4 +1/+1 counters'],
    [1, '1 +1/+1 counter'],
    [-1, '1 -1/-1 counter'],
    [-3, '3 -1/-1 counters'],
  ])('%i → "%s"', (n, expected) => {
    expect(ptCountersLabel(n)).toBe(expected);
  });
});
