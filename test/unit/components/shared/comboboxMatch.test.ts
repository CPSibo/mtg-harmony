import { describe, expect, it } from 'vitest';
import {
  filterGroups,
  matchText,
  segments,
} from '~/components/shared/comboboxMatch';

describe('matchText', () => {
  it('matches everything, unmarked, with an empty query', () => {
    expect(matchText('  ', 'Add card')).toEqual({
      rank: 0,
      label: [],
      description: [],
    });
  });

  it('ignores case', () => {
    expect(matchText('ADD', 'add card')?.label).toEqual([{ start: 0, end: 3 }]);
  });

  it('ranks exact, then prefix, then word prefix, then substring', () => {
    const rank = (label: string) => matchText('card', label)?.rank;
    const exact = rank('Card')!;
    const prefix = rank('Cards in view')!;
    const word = rank('Add card')!;
    const inside = rank('Discard')!;
    expect(exact).toBeLessThan(prefix);
    expect(prefix).toBeLessThan(word);
    expect(word).toBeLessThan(inside);
  });

  it('marks a word prefix over an earlier substring', () => {
    // "discard" holds "card" too, but the word "Card" is the better match.
    expect(matchText('card', 'Discard Card')?.label).toEqual([
      { start: 8, end: 12 },
    ]);
  });

  it('matches the description, below any label match', () => {
    const inLabel = matchText('fit', 'Zoom to fit')!;
    const inDescription = matchText('fit', 'Zoom', 'To fit every card')!;
    expect(inDescription.label).toEqual([]);
    expect(inDescription.description).toEqual([{ start: 3, end: 6 }]);
    expect(inLabel.rank).toBeLessThan(inDescription.rank);
  });

  it('matches several words anywhere, each marked, below a whole match', () => {
    const words = matchText('arrange all', 'Smart arrange', 'All cards')!;
    expect(words.label).toEqual([{ start: 6, end: 13 }]);
    expect(words.description).toEqual([{ start: 0, end: 3 }]);
    const whole = matchText('smart arr', 'Smart arrange')!;
    expect(whole.rank).toBeLessThan(words.rank);
  });

  it('needs every word to match', () => {
    expect(matchText('arrange goblin', 'Smart arrange')).toBeUndefined();
  });

  it("doesn't match what isn't there", () => {
    expect(matchText('xyz', 'Add card', 'From Scryfall')).toBeUndefined();
  });
});

describe('filterGroups', () => {
  const groups = [
    {
      id: 'board',
      label: 'Board',
      items: [{ label: 'Clear board' }, { label: 'Find on board' }],
    },
    {
      id: 'cards',
      label: 'Cards',
      items: [{ label: 'Add card' }, { label: 'Card details' }],
    },
  ];
  const labels = (query: string) =>
    filterGroups(groups, query).map((g) => [
      g.group.id,
      ...g.items.map((i) => i.item.label),
    ]);

  it('keeps every group and item, in order, with an empty query', () => {
    expect(labels('')).toEqual([
      ['board', 'Clear board', 'Find on board'],
      ['cards', 'Add card', 'Card details'],
    ]);
  });

  it('leaves out what doesn’t match, and groups left empty', () => {
    expect(labels('find')).toEqual([['board', 'Find on board']]);
  });

  it('ranks the items in a group, and puts the best group first', () => {
    expect(labels('card')).toEqual([['cards', 'Card details', 'Add card']]);
    // A word in "Card details" starts with "d"; the rest only hold one.
    expect(labels('d')).toEqual([
      ['cards', 'Card details', 'Add card'],
      ['board', 'Clear board', 'Find on board'],
    ]);
  });

  it('keeps ties in their order', () => {
    // Inside a word in each.
    expect(labels('ar')).toEqual(labels(''));
  });

  it('shows every item, however many', () => {
    const many = [
      {
        id: 'many',
        items: Array.from({ length: 30 }, (_, i) => ({ label: `Item ${i}` })),
      },
    ];
    expect(filterGroups(many, 'item')[0]!.items).toHaveLength(30);
  });

  it('leaves a group that ignores the filter as it is', () => {
    const searched = [
      { id: 'cards', ignoreFilter: true, items: [{ label: 'Llanowar Elves' }] },
    ];
    expect(filterGroups(searched, 'elf')[0]!.items).toEqual([
      { item: { label: 'Llanowar Elves' }, match: undefined },
    ]);
  });
});

describe('segments', () => {
  it('splits text into marked and plain runs', () => {
    expect(
      segments('Smart arrange', [
        { start: 0, end: 1 },
        { start: 6, end: 13 },
      ]),
    ).toEqual([
      { text: 'S', mark: true },
      { text: 'mart ', mark: false },
      { text: 'arrange', mark: true },
    ]);
  });

  it('is the whole text, unmarked, without ranges', () => {
    expect(segments('Add card', [])).toEqual([
      { text: 'Add card', mark: false },
    ]);
  });
});
