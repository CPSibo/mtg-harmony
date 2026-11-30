import { describe, expect, it } from 'vitest';
import { cardData, useBattlefieldStore } from '~/features/battlefield';
import { modifierByKey } from '~/types/MtgConcepts';
import { makeScryfallCard } from '../../fixtures/cards';
import type { ScryfallCard } from '~/types/Scryfall';

const walker = (loyalty = '3') =>
  makeScryfallCard({
    name: 'Chandra',
    type_line: 'Legendary Planeswalker — Chandra',
    loyalty,
  });

/** A Siege: a battle front with defense, a creature back. */
const siege = () =>
  makeScryfallCard({
    name: 'Invasion of Zendikar // Awakened Skyclave',
    layout: 'transform',
    image_uris: undefined,
    card_faces: [
      {
        name: 'Invasion of Zendikar',
        type_line: 'Battle — Siege',
        defense: '3',
        image_uris: { border_crop: 'front.jpg' },
      },
      {
        name: 'Awakened Skyclave',
        type_line: 'Creature — Elemental',
        power: '4',
        toughness: '4',
        image_uris: { border_crop: 'back.jpg' },
      },
    ],
  } as Partial<ScryfallCard>);

function cast(info: ScryfallCard, how: 'cast' | 'added' = 'cast') {
  const board = useBattlefieldStore();
  board.castCard(info, how);
  return { board, card: board.stacks.at(-1)!.primary };
}

describe('printed loyalty and defense (#272)', () => {
  it('keeps loyalty and defense in the card data', () => {
    expect(cardData(walker()).loyalty).toBe('3');
    expect(cardData(siege()).card_faces![0]!.defense).toBe('3');
  });

  it('has a Defense counter', () => {
    expect(modifierByKey('defense')?.name).toBe('Defense');
  });

  it('casts a planeswalker with its loyalty and a battle with its defense', () => {
    expect(cast(walker()).card.modifiers.get('loyalty')).toBe(3);
    expect(cast(siege()).card.modifiers.get('defense')).toBe(3);
  });

  it('casts the face it lands on', () => {
    const board = useBattlefieldStore();
    const info = makeScryfallCard({
      layout: 'modal_dfc',
      image_uris: undefined,
      card_faces: [
        {
          name: 'Front',
          type_line: 'Creature',
          image_uris: { border_crop: 'f.jpg' },
        },
        {
          name: 'Back',
          type_line: 'Legendary Planeswalker',
          loyalty: '5',
          image_uris: { border_crop: 'b.jpg' },
        },
      ],
    } as Partial<ScryfallCard>);
    board.castCard(info, 'cast', undefined, { flipped: true, turned: false });

    expect(board.stacks[0]!.primary.modifiers.get('loyalty')).toBe(5);
  });

  it('starts no counter for an X loyalty', () => {
    expect(cast(walker('X')).card.modifiers.has('loyalty')).toBe(false);
  });

  it("resets defense and custom P/T to the new face's on a flip, keeping loyalty", () => {
    const { board, card } = cast(siege());
    board.setModifierCount(card, 'loyalty', 2);
    board.toggleCustomPt(card);

    board.toggleFlipped(card);

    expect(card.modifiers.has('defense')).toBe(false);
    expect(card.modifiers.get('loyalty')).toBe(2);
    expect(card.customPt).toEqual({ power: 4, toughness: 4 });

    board.toggleFlipped(card);
    expect(card.modifiers.get('defense')).toBe(3);
  });

  it('says a battle is defeated when its last defense counter goes', () => {
    const { board, card } = cast(siege());

    board.changeModifier([card], 'defense', -2);
    expect(board.defeatedBattle).toBeNull();
    board.changeModifier([card], 'defense', -1);

    expect(board.defeatedBattle?.id).toBe(card.id);
  });

  it('defeats no card that is not a battle', () => {
    const { board, card } = cast(walker());
    board.setModifierCount(card, 'defense', 1);
    board.setModifierCount(card, 'defense', 0);

    expect(board.defeatedBattle).toBeNull();
  });
});
