import { describe, expect, it } from 'vitest';
import { useResultAspects } from '~/features/addCard/resultAspects';
import { useBattlefieldStore } from '~/features/battlefield';
import { makeScryfallCard } from '../../fixtures/cards';
import type { ScryfallCard } from '~/types/Scryfall';

// #274: Add Card results step through a card's sides like On-deck (#266),
// and add the card as shown: it mirrors a physical card lying that way.

const transform = () =>
  makeScryfallCard({
    name: 'Delver of Secrets // Insectile Aberration',
    layout: 'transform',
    image_uris: undefined,
    card_faces: [
      {
        name: 'Delver of Secrets',
        type_line: 'Creature — Human Wizard',
        image_uris: { border_crop: 'front.jpg' },
      },
      {
        name: 'Insectile Aberration',
        type_line: 'Creature — Human Insect',
        image_uris: { border_crop: 'back.jpg' },
      },
    ],
  } as Partial<ScryfallCard>);

const adventure = () =>
  makeScryfallCard({
    name: 'Bonecrusher Giant // Stomp',
    layout: 'adventure',
    card_faces: [
      { name: 'Bonecrusher Giant', type_line: 'Creature — Giant' },
      { name: 'Stomp', type_line: 'Instant — Adventure' },
    ],
  } as Partial<ScryfallCard>);

describe('Add Card result aspects', () => {
  it('step only cards with more than one aspect', () => {
    const aspects = useResultAspects();

    expect(aspects.hasAspects(transform())).toBe(true);
    expect(aspects.hasAspects(makeScryfallCard())).toBe(false);
  });

  it("show each result's own side, and step it", () => {
    const aspects = useResultAspects();
    const delver = transform();
    const other = transform();

    expect(aspects.stepLabel(delver)).toBe('Show back side');
    aspects.step(delver);

    expect(aspects.aspectOf(delver).flipped).toBe(true);
    expect(aspects.imageOf(delver)).toBe('back.jpg');
    expect(aspects.aspectOf(other).flipped).toBe(false);
    expect(aspects.imageOf(other)).toBe('front.jpg');
  });

  it('add a transform card on its back, as a mirrored card can lie', () => {
    const aspects = useResultAspects();
    const delver = transform();
    aspects.step(delver);
    const board = useBattlefieldStore();
    board.castCard(delver, 'added', undefined, aspects.aspectOf(delver));

    expect(board.stacks.at(-1)!.primary.flipped).toBe(true);
  });

  it('notes the spell half, which adds an adventure card on its adventure', () => {
    const aspects = useResultAspects();
    const giant = adventure();
    aspects.step(giant);

    expect(aspects.noteOf(giant)).toBe('Adds it on an adventure');
    const board = useBattlefieldStore();
    board.castCard(giant, 'added', undefined, aspects.aspectOf(giant));
    expect(board.stacks.at(-1)!.primary.presence).toBe('adventure');
  });

  it("name a split card's halves, noting only a stepped-to one", () => {
    const aspects = useResultAspects();
    const fireIce = makeScryfallCard({
      name: 'Fire // Ice',
      layout: 'split',
      card_faces: [
        { name: 'Fire', type_line: 'Instant' },
        { name: 'Ice', type_line: 'Instant' },
      ],
    } as Partial<ScryfallCard>);

    expect(aspects.stepLabel(fireIce)).toBe('Show Ice');
    expect(aspects.noteOf(fireIce)).toBeUndefined();
    aspects.step(fireIce);
    expect(aspects.noteOf(fireIce)).toBe('Adds Ice');
  });

  it('start over for a new search', () => {
    const aspects = useResultAspects();
    const delver = transform();
    aspects.step(delver);
    aspects.reset();

    expect(aspects.aspectOf(delver).flipped).toBe(false);
  });
});
