import { describe, expect, it } from 'vitest';
import {
  STANDARD_BACK_URI,
  aspectFace,
  aspectStepLabel,
  cardAspects,
  castAspect,
  nextAspect,
  spellHalf,
  castChoices,
  canTurn,
  isLandscape,
  isLandscapeFace,
  shownFaces,
  shownImageUri,
  showsImage,
} from '~/features/battlefield/cardFaces';
import { makeCard, makeScryfallCard } from '../../fixtures/cards';
import { cardData } from '~/features/battlefield/boardCard';
import { snapshotCard } from '~/features/eventLog/snapshot';
import type { ScryfallCard } from '~/types/Scryfall';

const card = (overrides: Partial<ScryfallCard>) =>
  makeCard({ scryfallInfo: cardData(makeScryfallCard(overrides)) });

const dfc = (frontType: string, backType: string) =>
  card({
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
  });

describe('shownImageUri', () => {
  it('shows the front image face up', () => {
    const c = makeCard();
    expect(shownImageUri(c)).toBe(c.scryfallInfo.image_uris!.border_crop);
  });

  it('shows the standard card back when a single-faced card is flipped over', () => {
    expect(shownImageUri({ ...makeCard(), flipped: true })).toBe(
      STANDARD_BACK_URI,
    );
  });

  it("shows a double-faced card's back face when flipped over", () => {
    const c = dfc('Creature — Human', 'Creature — Insect');
    expect(shownImageUri({ ...c, flipped: true })).toBe('back.jpg');
  });
});

describe('isLandscape', () => {
  it('is false for a normal card', () => {
    expect(isLandscape(makeCard())).toBe(false);
  });

  it('is true for a battle front, false for its transformed back', () => {
    const c = dfc('Battle — Siege', 'Creature — Elemental');
    expect(isLandscape(c)).toBe(true);
    expect(isLandscape({ ...c, flipped: true })).toBe(false);
  });

  it('is true for Rooms and classic split cards', () => {
    expect(
      isLandscape(
        card({
          layout: 'split',
          type_line: 'Enchantment — Room // Enchantment — Room',
        }),
      ),
    ).toBe(true);
    expect(
      isLandscape(card({ layout: 'split', type_line: 'Instant // Instant' })),
    ).toBe(true);
  });

  it('is false for Aftermath split cards', () => {
    expect(
      isLandscape(
        card({
          layout: 'split',
          type_line: 'Sorcery // Sorcery',
          keywords: ['Aftermath'],
        }),
      ),
    ).toBe(false);
  });

  it('is true for planes', () => {
    expect(isLandscape(card({ layout: 'planar' }))).toBe(true);
  });

  it('is false when a landscape card is flipped onto the standard back', () => {
    const c = card({ layout: 'split', type_line: 'Instant // Instant' });
    expect(isLandscape({ ...c, flipped: true })).toBe(false);
  });
});

describe('canTurn', () => {
  it('is true only for Kamigawa flip cards', () => {
    expect(canTurn(card({ layout: 'flip' }))).toBe(true);
    expect(canTurn(card({ layout: 'normal' }))).toBe(false);
  });
});

describe('isLandscapeFace', () => {
  it('reads Scryfall data directly, front by default', () => {
    const c = dfc('Battle — Siege', 'Creature — Elemental');
    expect(isLandscapeFace(c.scryfallInfo)).toBe(true);
    expect(isLandscapeFace(c.scryfallInfo, true)).toBe(false);
  });
});

describe('snapshotCard', () => {
  it('marks landscape cards so the log can turn their image', () => {
    expect(snapshotCard(dfc('Battle — Siege', 'Creature')).landscape).toBe(
      true,
    );
    expect(snapshotCard(makeCard()).landscape).toBeUndefined();
  });
});

describe('shownFaces', () => {
  it('gives a single-faced card its own text', () => {
    const c = card({ name: 'Bear', oracle_text: 'Hi.', type_line: 'Creature' });
    expect(shownFaces(c)).toEqual([
      expect.objectContaining({ name: 'Bear', oracle_text: 'Hi.' }),
    ]);
  });

  it('gives nothing for a face-down single-faced card', () => {
    expect(
      shownFaces({ ...card({ oracle_text: 'Hi.' }), flipped: true }),
    ).toEqual([]);
  });

  it('gives the face of a double-faced card that is showing', () => {
    const c = dfc('Creature', 'Land');
    expect(shownFaces(c).map((f) => f.name)).toEqual(['Front']);
    expect(shownFaces({ ...c, flipped: true }).map((f) => f.name)).toEqual([
      'Back',
    ]);
  });

  it('gives every half of a split card', () => {
    const c = card({
      layout: 'split',
      oracle_text: undefined,
      card_faces: [
        { name: 'Fire', oracle_text: 'Burn.' },
        { name: 'Ice', oracle_text: 'Tap.' },
      ],
    });
    expect(shownFaces(c).map((f) => f.name)).toEqual(['Fire', 'Ice']);
  });
});

describe('showsImage', () => {
  it('follows the setting unless the card chose art or text', () => {
    const plain = makeCard();
    expect(showsImage(plain, true)).toBe(true);
    expect(showsImage(plain, false)).toBe(false);

    const text = makeCard({ shownAs: 'text' });
    expect(showsImage(text, true)).toBe(false);
    expect(showsImage(text, false)).toBe(false);

    const art = makeCard({ shownAs: 'art' });
    expect(showsImage(art, true)).toBe(true);
    expect(showsImage(art, false)).toBe(true);
  });
});

// On-deck previews every aspect of a card, and casts it on the previewed one
// only where the card allows it (#266).
describe('card aspects (#266)', () => {
  const FRONT = { flipped: false, turned: false };
  const TURNED = { flipped: false, turned: true };
  const BACK = { flipped: true, turned: false };

  const withLayout = (layout: string, base = dfc('Creature', 'Creature')) => ({
    ...base.scryfallInfo,
    layout,
  });
  const flipCard = () =>
    card({
      layout: 'flip',
      card_faces: [
        { name: 'Top', type_line: 'Creature' },
        { name: 'Bottom', type_line: 'Legendary Creature' },
      ],
    }).scryfallInfo;

  describe('cardAspects', () => {
    it('is the front alone for a single-faced card', () => {
      expect(cardAspects(makeCard().scryfallInfo)).toEqual([FRONT]);
    });

    it('adds the back for a double-faced card', () => {
      expect(cardAspects(withLayout('transform'))).toEqual([FRONT, BACK]);
      expect(cardAspects(withLayout('modal_dfc'))).toEqual([FRONT, BACK]);
    });

    it('adds the front turned upside down for a flip card', () => {
      expect(cardAspects(flipCard())).toEqual([FRONT, TURNED]);
    });

    it('turns each face of a card that has a back and turns', () => {
      expect(cardAspects(withLayout('flip'))).toEqual([
        FRONT,
        TURNED,
        BACK,
        { flipped: true, turned: true },
      ]);
    });
  });

  describe('nextAspect', () => {
    it('steps through the aspects and wraps to the front', () => {
      const info = withLayout('flip');
      const seen = [FRONT];
      for (let i = 0; i < 4; i++) seen.push(nextAspect(info, seen.at(-1)!));
      expect(seen).toEqual([
        FRONT,
        TURNED,
        BACK,
        { flipped: true, turned: true },
        FRONT,
      ]);
    });

    it('goes back to the front from an aspect the card lacks', () => {
      expect(nextAspect(makeCard().scryfallInfo, BACK)).toEqual(FRONT);
    });
  });

  describe('castAspect', () => {
    it("casts a modal double-faced card's back", () => {
      expect(castAspect(withLayout('modal_dfc'), BACK)).toEqual(BACK);
    });

    it("casts a reversible card's back", () => {
      expect(castAspect(withLayout('reversible_card'), BACK)).toEqual(BACK);
    });

    it('casts transform cards and battles face up', () => {
      expect(castAspect(withLayout('transform'), BACK)).toEqual(FRONT);
      const battle = dfc('Battle — Siege', 'Creature').scryfallInfo;
      expect(castAspect(battle, BACK)).toEqual(FRONT);
    });

    it('casts a turned flip card upright', () => {
      expect(castAspect(flipCard(), TURNED)).toEqual(FRONT);
    });

    it('casts layouts it does not know face up', () => {
      expect(castAspect(withLayout('some_future_layout'), BACK)).toEqual(FRONT);
    });

    it('casts a modal double-faced card upright on its back', () => {
      expect(
        castAspect(withLayout('modal_dfc'), { flipped: true, turned: true }),
      ).toEqual(BACK);
    });
  });

  describe('aspectStepLabel', () => {
    it('names the step to the next aspect', () => {
      expect(aspectStepLabel(FRONT, TURNED)).toBe('Turn upside down');
      expect(aspectStepLabel(TURNED, BACK)).toBe('Show back side');
      expect(aspectStepLabel(BACK, FRONT)).toBe('Show front side');
      expect(aspectStepLabel(TURNED, FRONT)).toBe('Turn right side up');
    });
  });

  describe('aspectFace', () => {
    it("is the back face's index on a double-faced card's back", () => {
      expect(aspectFace(withLayout('modal_dfc'), BACK)).toBe(1);
    });

    it("is the turned half's index on a turned flip card", () => {
      expect(aspectFace(flipCard(), TURNED)).toBe(1);
    });

    it('is undefined on the front', () => {
      expect(aspectFace(withLayout('modal_dfc'), FRONT)).toBeUndefined();
      expect(aspectFace(makeCard().scryfallInfo, BACK)).toBeUndefined();
    });
  });

  describe('snapshotCard', () => {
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
});

// Adventures, prepare cards and modal double-faced cards with a spell back
// have a half that isn't a permanent (#271).
describe('spell halves (#271)', () => {
  const FRONT = { flipped: false, turned: false };
  const SPELL = { flipped: false, turned: false, spell: true };
  const BACK = { flipped: true, turned: false };

  const twoHalves = (layout: string) =>
    card({
      name: 'Bonecrusher Giant // Stomp',
      layout,
      card_faces: [
        { name: 'Bonecrusher Giant', type_line: 'Creature — Giant' },
        { name: 'Stomp', type_line: 'Instant — Adventure' },
      ],
    }).scryfallInfo;
  const mdfc = (backType: string) =>
    card({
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
          type_line: backType,
          image_uris: { border_crop: 'b.jpg' },
        },
      ],
    }).scryfallInfo;

  // An adventure card asks which half it casts as it's cast, like a split
  // card, rather than with the step button.
  it("doesn't step an adventure card: it asks as it's cast", () => {
    const info = twoHalves('adventure');
    expect(cardAspects(info)).toEqual([FRONT]);
    expect(castChoices(info)).toEqual([
      { name: 'Bonecrusher Giant', cost: '', aspect: FRONT },
      { name: 'Stomp', cost: '', aspect: SPELL },
    ]);
    expect(castAspect(info, SPELL)).toEqual(SPELL);
    expect(aspectFace(info, SPELL)).toBe(1);
  });

  // A preparation card is a creature card everywhere: its prepare spell is
  // only ever cast as a copy from exile, while the creature is prepared.
  it('casts a prepare card only as its creature', () => {
    const info = twoHalves('prepare');
    expect(cardAspects(info)).toEqual([FRONT]);
    expect(castChoices(info)).toEqual([]);
    expect(castAspect(info, SPELL)).toEqual(FRONT);
    expect(spellHalf(info, SPELL)).toBeUndefined();
  });

  it('knows which aspects cast a spell, and its name', () => {
    expect(spellHalf(twoHalves('adventure'), SPELL)).toEqual({
      name: 'Stomp',
      adventure: true,
    });
    expect(spellHalf(mdfc('Sorcery'), BACK)).toEqual({
      name: 'Back',
      adventure: false,
    });
    expect(spellHalf(mdfc('Land'), BACK)).toBeUndefined();
    expect(spellHalf(twoHalves('adventure'), FRONT)).toBeUndefined();
  });
});

// A split card is two spells on one card (#271): it casts one half, or with
// fuse both, picked in a window as it's cast rather than with the step button.
describe('split cards (#271)', () => {
  const FRONT = { flipped: false, turned: false };
  const SECOND = { flipped: false, turned: false, spell: true };
  const FUSED = { flipped: false, turned: false, fused: true };

  const split = (keywords: string[] = []) =>
    makeScryfallCard({
      name: 'Fire // Ice',
      layout: 'split',
      keywords,
      card_faces: [
        { name: 'Fire', type_line: 'Instant', mana_cost: '{1}{R}' },
        { name: 'Ice', type_line: 'Instant', mana_cost: '{1}{U}' },
      ],
    } as Partial<ScryfallCard>);

  const room = () =>
    makeScryfallCard({
      name: 'Bottomless Pool // Locker Room',
      layout: 'split',
      card_faces: [
        { name: 'Bottomless Pool', type_line: 'Enchantment — Room' },
        { name: 'Locker Room', type_line: 'Enchantment — Room' },
      ],
    } as Partial<ScryfallCard>);

  it("don't step: the halves are picked as the card is cast", () => {
    expect(cardAspects(split(['Fuse']))).toEqual([FRONT]);
  });

  it('offer each half to cast, and both with fuse', () => {
    expect(castChoices(split())).toEqual([
      { name: 'Fire', cost: '{1}{R}', aspect: FRONT },
      { name: 'Ice', cost: '{1}{U}', aspect: SECOND },
    ]);
    expect(castChoices(split(['Fuse'])).at(-1)).toEqual({
      name: 'Both halves',
      cost: '{1}{R}{1}{U}',
      aspect: FUSED,
    });
    expect(castChoices(room())).toEqual([]);
  });

  it('cast the half picked', () => {
    expect(castAspect(split(), SECOND)).toEqual(SECOND);
    expect(castAspect(split(['Fuse']), FUSED)).toEqual(FUSED);
    expect(castAspect(split(), FUSED)).toEqual(FRONT);
    expect(spellHalf(split(), FRONT)).toEqual({
      name: 'Fire',
      adventure: false,
    });
    expect(spellHalf(split(), SECOND)?.name).toBe('Ice');
    expect(spellHalf(split(['Fuse']), FUSED)?.name).toBe('Fire and Ice');
  });

  it("leave Rooms alone: they're permanents with doors", () => {
    expect(spellHalf(room(), FRONT)).toBeUndefined();
  });
});
