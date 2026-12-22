import { describe, expect, it } from 'vitest';
import { useBattlefieldStore } from '~/features/battlefield';
import { useEventLogStore } from '~/features/eventLog';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';

function cards(n: number) {
  const battlefield = useBattlefieldStore();
  return Array.from(
    { length: n },
    () => putOnBoard(battlefield, makeCard()).primary,
  );
}

describe('acting on several cards (#221)', () => {
  it('taps them all if any is untapped, else untaps them all', () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = cards(2);
    a!.tapped = true;
    battlefield.tapOrUntap([a!, b!]);
    expect([a!.tapped, b!.tapped]).toEqual([true, true]);
    battlefield.tapOrUntap([a!, b!]);
    expect([a!.tapped, b!.tapped]).toEqual([false, false]);
  });

  it("changes each card's count by the amount, never below zero", () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = cards(2);
    battlefield.setModifierCount(a!, 'loyalty', 3);
    battlefield.changeModifier([a!, b!], 'loyalty', 1);
    expect(a!.modifiers.get('loyalty')).toBe(4);
    expect(b!.modifiers.get('loyalty')).toBe(1);
    battlefield.changeModifier([a!, b!], 'loyalty', -2);
    expect(a!.modifiers.get('loyalty')).toBe(2);
    expect(b!.modifiers.has('loyalty')).toBe(false);
  });

  it("clears every card's counters and keywords", () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = cards(2);
    battlefield.setModifierCount(a!, 'plus-one', 3);
    battlefield.setModifierCount(b!, 'flying', 1);
    battlefield.clearModifiersOf([a!, b!]);
    expect(a!.modifiers.size + b!.modifiers.size).toBe(0);
  });

  it('copies each card in one log group', () => {
    const battlefield = useBattlefieldStore();
    const log = useEventLogStore();
    const targets = cards(3);
    const copies = battlefield.copyCards(targets, 'card');
    expect(copies).toHaveLength(3);
    expect(battlefield.stacks).toHaveLength(6);
    const logged = log.entries.filter((e) => e.type === 'copied');
    expect(logged).toHaveLength(3);
    expect(new Set(logged.map((e) => e.groupId)).size).toBe(1);
    expect(logged[0]!.groupId).toBeTruthy();
  });

  it('removes each card in one log group', () => {
    const battlefield = useBattlefieldStore();
    const log = useEventLogStore();
    const targets = cards(3);
    battlefield.removeCards(targets.slice(0, 2));
    expect(battlefield.stacks).toHaveLength(1);
    const logged = log.entries.filter((e) => e.type === 'removed');
    expect(logged).toHaveLength(2);
    expect(logged[0]!.groupId).toBe(logged[1]!.groupId);
  });
});

// The selection overflow menu (#222).
describe('acting on several stacks (#222)', () => {
  const stacks = (n: number) =>
    Array.from({ length: n }, () =>
      putOnBoard(useBattlefieldStore(), makeCard()),
    );

  it('proliferates: one more of each counter a card has, keywords alone', () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = stacks(2).map((s) => s.primary);
    battlefield.setModifierCount(a!, 'plus-one', 2);
    battlefield.setModifierCount(a!, 'flying', 1);
    battlefield.setModifierCount(b!, 'loyalty', 3);
    battlefield.proliferate([a!, b!]);
    expect(Object.fromEntries(a!.modifiers)).toEqual({
      'plus-one': 3,
      flying: 1,
    });
    expect(Object.fromEntries(b!.modifiers)).toEqual({ loyalty: 4 });
  });

  // #342: being goaded isn't a counter, though its symbol says it is.
  it('leaves Goad alone when it proliferates', () => {
    const battlefield = useBattlefieldStore();
    const card = stacks(1)[0]!.primary;
    battlefield.setModifierCount(card, 'goad', 1);
    battlefield.proliferate([card]);
    expect(card.modifiers.get('goad')).toBe(1);
  });

  it('brings stacks to the front, keeping their order', () => {
    const battlefield = useBattlefieldStore();
    const [a, b, c] = stacks(3);
    battlefield.bringAllToFront([b!, a!]);
    expect(battlefield.orderedStacks.map((s) => s.id)).toEqual([
      c!.id,
      a!.id,
      b!.id,
    ]);
  });

  it('flips them all over if any is face up, else back', () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = stacks(2).map((s) => s.primary);
    a!.flipped = true;
    battlefield.flipAll([a!, b!]);
    expect([a!.flipped, b!.flipped]).toEqual([true, true]);
    battlefield.flipAll([a!, b!]);
    expect([a!.flipped, b!.flipped]).toEqual([false, false]);
  });

  it('explodes every stack', () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = stacks(2);
    a!.attachments.add(makeCard());
    b!.unders.add(makeCard());
    battlefield.explodeAll([a!, b!]);
    expect(battlefield.stacks).toHaveLength(4);
  });

  it('attaches several cards to one target, logged as one group', () => {
    const battlefield = useBattlefieldStore();
    const log = useEventLogStore();
    const [a, b, target] = stacks(3);
    battlefield.startAttachingAll([a!.primary, b!.primary], 'attach');
    expect(battlefield.isValidAttachmentTarget(a!.primary)).toBe(false);
    expect(battlefield.isValidAttachmentTarget(target!.primary)).toBe(true);
    battlefield.finishAttaching(
      battlefield.stacks.find((s) => s.id === target!.id)!,
    );
    expect(battlefield.stacks).toHaveLength(1);
    expect(battlefield.stacks[0]!.attachments.size).toBe(2);
    expect(battlefield.isAttaching).toBe(false);
    const logged = log.entries.filter((e) => e.type === 'attached');
    expect(logged).toHaveLength(2);
    expect(logged[0]!.groupId).toBe(logged[1]!.groupId);
  });

  it('shows each card as text if any shows art, else as art', () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = stacks(2).map((s) => s.primary);
    a!.shownAs = 'text';
    battlefield.showAllAs([a!, b!], true);
    expect([a!.shownAs, b!.shownAs]).toEqual(['text', 'text']);
    battlefield.showAllAs([a!, b!], true);
    expect([a!.shownAs, b!.shownAs]).toEqual(['art', 'art']);
  });

  it("clears every card's own art-or-text setting", () => {
    const battlefield = useBattlefieldStore();
    const [a, b] = stacks(2).map((s) => s.primary);
    a!.shownAs = 'text';
    b!.shownAs = 'art';
    battlefield.clearShownAs();
    expect([a!.shownAs, b!.shownAs]).toEqual([undefined, undefined]);
  });
});
