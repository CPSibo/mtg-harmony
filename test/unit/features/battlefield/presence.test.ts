import { nextTick } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import {
  arrangeRow,
  readSavedCard,
  useBattlefieldStore,
} from '~/features/battlefield';
import {
  offBattlefieldReason,
  onBattlefield,
} from '~/features/battlefield/presence';
import { useSelectByType } from '~/features/battlefield/selectByType';
import { useEventLogStore } from '~/features/eventLog';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';

/** An adventure card, as Scryfall has Bonecrusher Giant. */
function bonecrusher() {
  return makeScryfallCard({
    name: 'Bonecrusher Giant // Stomp',
    layout: 'adventure',
    type_line: 'Creature — Giant // Instant — Adventure',
    card_faces: [
      {
        name: 'Bonecrusher Giant',
        type_line: 'Creature — Giant',
        power: '4',
        toughness: '3',
      },
      { name: 'Stomp', type_line: 'Instant — Adventure' },
    ],
  });
}

/** A board with an adventure card sent on its adventure, and a plain card. */
function boardWithAdventurer() {
  const board = useBattlefieldStore();
  board.castCard(bonecrusher(), 'added');
  board.castCard(makeScryfallCard({ name: 'Bear', type_line: 'Creature' }));
  const [giant, bear] = board.stacks.map((s) => s.primary);
  board.sendOnAdventure(giant!);
  useEventLogStore().reset();
  return { board, giant: giant!, bear: bear! };
}

describe('presence (#270)', () => {
  it('starts on the battlefield', () => {
    const card = makeCard();

    expect(onBattlefield(card)).toBe(true);
    expect(offBattlefieldReason(card)).toBeUndefined();
  });

  it('sends only adventure cards on an adventure', () => {
    const { board, bear, giant } = boardWithAdventurer();
    board.sendOnAdventure(bear);

    expect(giant.presence).toBe('adventure');
    expect(onBattlefield(bear)).toBe(true);
    expect(offBattlefieldReason(giant)).toMatch(/cast it as a creature/);
  });

  it('leaves its stack, and its stack-mates stay on the board', () => {
    const board = useBattlefieldStore();
    board.castCard(bonecrusher(), 'added');
    board.castCard(makeScryfallCard({ name: 'Aura' }), 'added');
    board.castCard(makeScryfallCard({ name: 'Host' }), 'added');
    const [giant, aura, host] = board.stacks.map((s) => s.primary);
    board.dropCardOn(aura!, giant!.stack!, 'attach');
    board.toggleTapped(giant!);
    board.setModifierCount(giant!, 'charge', 1);

    board.sendOnAdventure(giant!);
    expect(board.stacks).toHaveLength(3);
    expect(giant!.tapped || giant!.modifiers.size).toBeFalsy();

    board.castCreature(giant!);
    board.dropCardOn(giant!, host!.stack!, 'attach');
    board.sendOnAdventure(giant!);
    expect(board.stacks).toHaveLength(3);
    expect(host!.stack!.attachments.size).toBe(0);
  });

  it("doesn't tap, count or set P/T on a card on an adventure", () => {
    const { board, giant, bear } = boardWithAdventurer();

    board.toggleTapped(giant);
    board.tapOrUntap([giant, bear]);
    board.setModifierCount(giant, 'charge', 2);
    board.changeModifier([giant, bear], 'shield', 1);
    board.toggleCustomPt(giant);

    expect(giant.tapped).toBe(false);
    expect(bear.tapped).toBe(true);
    expect(giant.modifiers.size).toBe(0);
    expect(bear.modifiers.get('shield')).toBe(1);
    expect(giant.customPt).toBeUndefined();
  });

  it("can't be attached, put under, or have cards placed on it", () => {
    const { board, giant, bear } = boardWithAdventurer();

    board.dropCardOn(giant, bear.stack!, 'attach');
    board.dropCardOn(bear, giant.stack!, 'under');

    expect(board.stacks.map((s) => s.primary.id)).toEqual([giant.id, bear.id]);
    expect(board.canOfferDragMenu(giant.stack!, bear.stack!)).toBe(false);
    expect(board.canOfferDragMenu(bear.stack!, giant.stack!)).toBe(false);
    board.startAttaching(bear);
    expect(board.isValidAttachmentTarget(giant)).toBe(false);
  });

  it('is left out of select by type, and arranged in a row of its own', () => {
    const { giant } = boardWithAdventurer();
    const byType = useSelectByType();
    byType.open();
    byType.setQuery('creature');

    expect(byType.matches.map((s) => s.primary.scryfallInfo.name)).toEqual([
      'Bear',
    ]);
    expect(arrangeRow(giant)).toBe('away');
  });

  it('casts the creature, back on the battlefield, logged', () => {
    const { board, giant } = boardWithAdventurer();

    board.castCreature(giant);

    expect(onBattlefield(giant)).toBe(true);
    expect(useEventLogStore().entries.map((e) => e.type)).toEqual(['cast']);
  });

  it('copies a card on an adventure onto the battlefield', () => {
    const { board, giant } = boardWithAdventurer();

    expect(onBattlefield(board.copyCard(giant, 'counters').primary)).toBe(true);
  });

  it('keeps it through a save, and drops a presence it does not know', async () => {
    vi.useFakeTimers();
    const { board } = boardWithAdventurer();
    await nextTick();
    vi.runAllTimers();
    board.reset();
    board.load();

    expect(board.stacks[0]!.primary.presence).toBe('adventure');
    expect(readSavedCard({ ...makeCard(), presence: 'library' })).toBeNull();
  });
});
