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

  // Card details sends a mirrored adventure card on its adventure.
  it("don't step an adventure card: it's added as it comes", () => {
    const aspects = useResultAspects();
    const giant = adventure();

    expect(aspects.hasAspects(giant)).toBe(false);
    expect(aspects.noteOf(giant)).toBeUndefined();
  });

  it('notes the spell a modal double-faced card is added as', () => {
    const aspects = useResultAspects();
    const card = makeScryfallCard({
      name: 'Sea Gate, Reborn // Sea Gate Restoration',
      layout: 'modal_dfc',
      image_uris: undefined,
      card_faces: [
        {
          name: 'Sea Gate, Reborn',
          type_line: 'Land',
          image_uris: { border_crop: 'front.jpg' },
        },
        {
          name: 'Sea Gate Restoration',
          type_line: 'Sorcery',
          image_uris: { border_crop: 'back.jpg' },
        },
      ],
    } as Partial<ScryfallCard>);

    expect(aspects.noteOf(card)).toBeUndefined();
    aspects.step(card);
    expect(aspects.noteOf(card)).toBe('Adds Sea Gate Restoration');
  });

  it("don't step a split card: it's added as it comes", () => {
    const aspects = useResultAspects();
    const fireIce = makeScryfallCard({
      name: 'Fire // Ice',
      layout: 'split',
      card_faces: [
        { name: 'Fire', type_line: 'Instant' },
        { name: 'Ice', type_line: 'Instant' },
      ],
    } as Partial<ScryfallCard>);

    expect(aspects.hasAspects(fireIce)).toBe(false);
    expect(aspects.noteOf(fireIce)).toBeUndefined();
  });

  it('start over for a new search', () => {
    const aspects = useResultAspects();
    const delver = transform();
    aspects.step(delver);
    aspects.reset();

    expect(aspects.aspectOf(delver).flipped).toBe(false);
  });
});
