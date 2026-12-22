import { describe, expect, it } from 'vitest';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import {
  classLevels,
  progressAriaLabel,
  progressLabel,
  roman,
  sagaChapters,
} from '~/features/battlefield/progress';
import { isCounter, modifierByKey } from '~/types/MtgConcepts';
import { makeScryfallCard } from '../../fixtures/cards';

// #273: Sagas, Classes, levelers and Cases show where they are.

const saga = (chapters = 'I — Draw a card.\nII, III — Scry 2.') =>
  createBoardCard(
    makeScryfallCard({
      name: 'The Eldest Reborn',
      type_line: 'Enchantment — Saga',
      oracle_text: `(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\n${chapters}`,
    }),
  );

const klass = () =>
  createBoardCard(
    makeScryfallCard({
      name: 'Druid Class',
      type_line: 'Enchantment — Class',
      oracle_text:
        '(Gain the next level as a sorcery to add its ability.)\nWhenever a land you control enters, you gain 1 life.\n{2}{G}: Level 2\nYou may play an additional land on each of your turns.\n{4}{G}: Level 3\nWhen this Class becomes level 3, target land you control becomes a creature.',
    }),
  );

const leveler = () =>
  createBoardCard(
    makeScryfallCard({
      name: 'Joraga Treespeaker',
      layout: 'leveler',
      type_line: 'Creature — Elf Druid',
      oracle_text: 'Level up {1}{G}\nLEVEL 1-4\n1/2\n{T}: Add {G}{G}.',
    }),
  );

const detective = () =>
  createBoardCard(
    makeScryfallCard({
      name: 'Case of the Stashed Skeleton',
      type_line: 'Enchantment — Case',
    }),
  );

describe('roman', () => {
  it.each([
    [1, 'I'],
    [2, 'II'],
    [3, 'III'],
    [4, 'IV'],
    [6, 'VI'],
    [9, 'IX'],
  ])('%i → %s', (n, expected) => {
    expect(roman(n)).toBe(expected);
  });
});

describe('Sagas', () => {
  it('count their chapters from the chapter markers', () => {
    expect(sagaChapters(saga())).toBe(3);
    expect(sagaChapters(saga('I, II — Mill.\nIII — Draw.\nIV — Win.'))).toBe(4);
    expect(sagaChapters(klass())).toBeUndefined();
  });

  it('enter with a lore counter, shown as their chapter', () => {
    const card = saga();

    expect(card.modifiers.get('lore')).toBe(1);
    expect(progressLabel(card, 'lore', 1)).toBe('I / III');
    expect(progressLabel(card, 'lore', 3)).toBe('III / III');
  });

  it('keep lore counters as counters, so proliferate advances them', () => {
    const board = useBattlefieldStore();
    const card = saga();
    board.proliferate([card]);

    expect(card.modifiers.get('lore')).toBe(2);
  });

  // #342: Add Card can put a double-faced Saga down on its creature side.
  it('enter without a lore counter on a back that is no Saga', () => {
    const image_uris = { border_crop: 'https://img.example/face.jpg' };
    const info = makeScryfallCard({
      layout: 'transform',
      image_uris: undefined,
      card_faces: [
        {
          name: 'Fable',
          type_line: 'Enchantment — Saga',
          oracle_text: 'I — Make a Goblin.\nII — Rummage.\nIII — Transform.',
          image_uris,
        },
        { name: 'Reflection', type_line: 'Creature — Goblin', image_uris },
      ],
    });
    const board = useBattlefieldStore();
    const front = board.castCard(info, 'added').primary;
    const back = board.castCard(info, 'added', undefined, {
      flipped: true,
      turned: false,
    }).primary;

    expect(front.modifiers.get('lore')).toBe(1);
    expect(back.flipped).toBe(true);
    expect(back.modifiers.size).toBe(0);
  });

  it('leave lore counters on other cards as counts', () => {
    expect(progressLabel(klass(), 'lore', 2)).toBeUndefined();
  });
});

describe('Classes', () => {
  it('know their highest level', () => {
    expect(classLevels(klass())).toBe(3);
    expect(classLevels(saga())).toBeUndefined();
  });

  it('enter at level 1, shown out of their highest', () => {
    const card = klass();

    expect(card.modifiers.get('class-level')).toBe(1);
    expect(progressLabel(card, 'class-level', 2)).toBe('2 / 3');
    expect(progressAriaLabel(card, 'class-level', 2)).toBe(
      'Class level 2 of 3',
    );
  });

  it("aren't counters, so proliferate leaves them", () => {
    expect(isCounter('class-level')).toBe(false);
  });
});

describe('levelers', () => {
  it('start with no level counters, which are counters', () => {
    expect(leveler().modifiers.has('level')).toBe(false);
    expect(isCounter('level')).toBe(true);
    expect(progressLabel(leveler(), 'level', 3)).toBe('3');
    expect(progressAriaLabel(leveler(), 'level', 3)).toBe('Level 3');
  });
});

// Not mana-font's leveler symbol, which reads badly at badge size.
it('levels show as chevrons', () => {
  expect(modifierByKey('level')?.symbol).toBe('i-lucide-chevrons-up');
  expect(modifierByKey('class-level')?.symbol).toBe('i-lucide-chevrons-up');
});

describe('Cases', () => {
  it('have a Solved marker, not a counter, with no count to show', () => {
    expect(detective().modifiers.has('solved')).toBe(false);
    expect(modifierByKey('solved')?.name).toBe('Solved');
    expect(isCounter('solved')).toBe(false);
    expect(progressLabel(detective(), 'solved', 1)).toBe('');
  });
});
