import { describe, expect, it } from 'vitest';
import {
  describeEntry,
  entryDetails,
  filterEntries,
  scryfallCardFromSnapshot,
  takeNewest,
  useEventLogStore,
  type EventEntry,
} from '~/features/eventLog';
import { isLandscapeFace } from '~/features/battlefield/cardFaces';
import type { ScryfallCard } from '~/types/Scryfall';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';

function sampleLog() {
  const log = useEventLogStore();
  const ooze = makeCard({ name: 'Smoke Ooze' });
  const host = makeCard({ name: 'Grizzly Host' });
  log.record('fetched', { card: makeScryfallCard({ name: 'Smoke Ooze' }) });
  log.record('cast', { card: ooze });
  log.record('attached', { card: ooze, target: host });
  log.record('copied', {
    card: makeCard({ name: 'Grizzly Host' }),
    source: host,
    mode: 'stack',
  });
  log.record('boardCleared', {});
  return log.entries;
}

describe('filterEntries', () => {
  it('lists every entry, newest first, with no filter', () => {
    const entries = sampleLog();

    expect(filterEntries(entries, {}).map((e) => e.type)).toEqual([
      'boardCleared',
      'copied',
      'attached',
      'cast',
      'fetched',
    ]);
  });

  it('keeps only the chosen types', () => {
    const types = filterEntries(sampleLog(), {
      types: ['cast', 'fetched'],
    }).map((e) => e.type);

    expect(types).toEqual(['cast', 'fetched']);
  });

  it('matches part of any card name in the entry, ignoring case', () => {
    const types = filterEntries(sampleLog(), { name: 'grizzly' }).map(
      (e) => e.type,
    );

    expect(types).toEqual(['copied', 'attached']);
  });

  it('combines both filters', () => {
    const types = filterEntries(sampleLog(), {
      name: 'ooze',
      types: ['attached', 'copied'],
    }).map((e) => e.type);

    expect(types).toEqual(['attached']);
  });
});

describe('describeEntry', () => {
  it('says what happened in words', () => {
    const log = useEventLogStore();
    sampleLog();
    log.record('putUnder', {
      card: makeCard({ name: 'A' }),
      target: makeCard({ name: 'B' }),
    });
    log.record('removed', { card: makeCard({ name: 'C' }) });
    log.record('added', { card: makeCard({ name: 'D' }) });
    log.record('cast', {
      card: makeScryfallCard({ name: 'E' }),
      toGraveyard: true,
    });
    log.record('cast', {
      card: makeScryfallCard({ name: 'F // G' }),
      toGraveyard: true,
      half: 'G',
    });
    log.record('cast', {
      card: makeScryfallCard({ name: 'H // I' }),
      half: 'I',
    });
    log.startNewGame('newGame');

    expect(log.history.map((e: EventEntry) => describeEntry(e))).toEqual([
      'Fetched Smoke Ooze',
      'Cast Smoke Ooze',
      'Attached Smoke Ooze to Grizzly Host',
      'Copied Grizzly Host (everything)',
      'Cleared the board',
      'Put A under B',
      'Removed C',
      'Added D',
      'Cast E to the graveyard',
      'Cast F // G as G to the graveyard',
      'Cast H // I as I',
      'New game (from the menu)',
    ]);
  });
});

// #173
describe('takeNewest', () => {
  it('takes from the newer list first, then the older, up to the limit', () => {
    expect(takeNewest([3, 2], [1, 0], 3)).toEqual([3, 2, 1]);
    expect(takeNewest([5, 4, 3, 2], [1], 3)).toEqual([5, 4, 3]);
    expect(takeNewest([], [1, 0], 5)).toEqual([1, 0]);
  });
});

describe('scryfallCardFromSnapshot', () => {
  it('rebuilds enough of a Scryfall card to cast it again', () => {
    const original = makeScryfallCard({ name: 'Again' });
    const log = useEventLogStore();
    const entry = log.record('fetched', { card: original });

    const card = scryfallCardFromSnapshot(entry.card);

    expect(card).toMatchObject({
      id: original.id,
      name: 'Again',
      scryfall_uri: original.scryfall_uri,
      image_uris: { border_crop: original.image_uris!.border_crop },
    });
  });

  it.each([
    [
      'a split card',
      { layout: 'split', type_line: 'Instant // Sorcery' },
      true,
    ],
    ['a plane', { layout: 'planar', type_line: 'Plane — Dominaria' }, true],
    [
      'an aftermath card',
      {
        layout: 'split',
        type_line: 'Sorcery // Sorcery',
        keywords: ['Aftermath'],
      },
      false,
    ],
  ] as const)('keeps %s on its orientation', (_, overrides, landscape) => {
    const original = makeScryfallCard({
      ...overrides,
      keywords: 'keywords' in overrides ? [...overrides.keywords] : [],
      card_faces: [
        { name: 'Left', type_line: overrides.type_line.split(' // ')[0] },
        { name: 'Right', type_line: overrides.type_line.split(' // ')[1] },
      ],
    } as Partial<ScryfallCard>);
    const log = useEventLogStore();
    const entry = log.record('fetched', { card: original });

    const rebuilt = scryfallCardFromSnapshot(entry.card);

    expect(isLandscapeFace(rebuilt)).toBe(landscape);
    // Logged again from the rebuilt card, as a cast after Previous is.
    const again = log.record('cast', {
      card: { ...makeCard(), scryfallInfo: rebuilt },
    });
    expect(!!again.card.landscape).toBe(landscape);
  });
});

describe('event log window', () => {
  it('opens and closes', () => {
    const log = useEventLogStore();

    log.openWindow();
    expect(log.windowIsOpen).toBe(true);
    log.closeWindow();
    expect(log.windowIsOpen).toBe(false);
  });
});

// #143
describe('meld entries', () => {
  it('say which halves melded into which card, and back', () => {
    const log = useEventLogStore();
    const halves = {
      source: makeCard({ name: 'Bruna' }),
      target: makeCard({ name: 'Gisela' }),
    };
    const card = makeCard({ name: 'Brisela' });
    log.record('melded', { card, ...halves });
    log.record('unmelded', { card, ...halves });

    expect(log.entries.map((e: EventEntry) => describeEntry(e))).toEqual([
      'Melded Bruna and Gisela into Brisela',
      'Unmelded Brisela into Bruna and Gisela',
    ]);
    expect(log.entries.map((e: EventEntry) => entryDetails(e))).toEqual([
      'Bruna and Gisela into Brisela',
      'Brisela into Bruna and Gisela',
    ]);
  });
});

// #203
describe('token entries', () => {
  it('say which card created the token', () => {
    const log = useEventLogStore();
    log.record('tokenCreated', {
      card: makeCard({ name: 'Ooze' }),
      source: makeCard({ name: 'Mitotic Slime' }),
    });

    expect(describeEntry(log.entries[0]!)).toBe(
      'Created Ooze from Mitotic Slime',
    );
    expect(entryDetails(log.entries[0]!)).toBe('Ooze from Mitotic Slime');
    expect(filterEntries(log.entries, { name: 'slime' })).toHaveLength(1);
  });
});
