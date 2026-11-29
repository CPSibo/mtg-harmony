import { describe, expect, it } from 'vitest';
import { cardData } from '~/features/battlefield/boardCard';
import { snapshotCard } from '~/features/eventLog/snapshot';
import type { ScryfallCard } from '~/types/Scryfall';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';

const dfc = (frontType: string, backType: string) =>
  makeCard({
    scryfallInfo: cardData(
      makeScryfallCard({
        layout: 'transform',
        image_uris: undefined,
        card_faces: [
          {
            name: 'Front',
            type_line: frontType,
            image_uris: { border_crop: 'front.jpg' },
          },
          {
            name: 'Back',
            type_line: backType,
            image_uris: { border_crop: 'back.jpg' },
          },
        ],
      } satisfies Partial<ScryfallCard>),
    ),
  });

describe('snapshotCard', () => {
  it('snapshots a Scryfall card without an instance ID', () => {
    const scryfall = makeScryfallCard({ name: 'Fetched' });

    expect(snapshotCard(scryfall)).toEqual({
      scryfallId: scryfall.id,
      name: 'Fetched',
      imageUri: scryfall.image_uris!.border_crop,
      scryfallUri: scryfall.scryfall_uri,
      text: { mana_cost: '{1}{R}' },
    });
  });

  it('marks landscape cards so the log can turn their image', () => {
    expect(snapshotCard(dfc('Battle — Siege', 'Creature')).landscape).toBe(
      true,
    );
    expect(snapshotCard(makeCard()).landscape).toBeUndefined();
  });

  // #266
  it("logs a double-faced card on its back with the back's image", () => {
    const c = dfc('Creature', 'Battle — Siege');
    const shot = snapshotCard({ ...c, flipped: true });
    expect(shot.imageUri).toBe('back.jpg');
    expect(shot.landscape).toBe(true);
  });

  it('logs a face-down single-faced card with its front', () => {
    const c = makeCard();
    expect(snapshotCard({ ...c, flipped: true }).imageUri).toBe(
      c.scryfallInfo.image_uris!.border_crop,
    );
  });
});
