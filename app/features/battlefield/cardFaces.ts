import { pickImageUri } from '~/composables/useScryfall';
import { cardImage } from './boardCard';
import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard, ScryfallCardFace } from '~/types/Scryfall';

/**
 * The standard Magic card back. Every single-faced card shares it, so one URL
 * means the browser fetches and caches it once.
 */
export const STANDARD_BACK_URI =
  'https://backs.scryfall.io/normal/0/a/0aeebaf5-8c7d-4636-9e82-8c27447861f7.jpg';

/** The back face, when the card has its own back image (double-faced cards). */
function backFace(info: ScryfallCard): ScryfallCardFace | undefined {
  const back = info.card_faces?.[1];
  return back?.image_uris ? back : undefined;
}

/** Whether the card shows its art: its own choice, else the setting. */
export function showsImage(card: BoardCard, imagesEnabled: boolean): boolean {
  return card.shownAs ? card.shownAs === 'art' : imagesEnabled;
}

/** The image the card shows: its front, its back face, or the standard back. */
export function shownImageUri(card: BoardCard): string {
  if (!card.flipped) return cardImage(card);
  const back = backFace(card.scryfallInfo);
  return (
    (back && pickImageUri({ image_uris: back.image_uris } as ScryfallCard)) ??
    STANDARD_BACK_URI
  );
}

const LANDSCAPE_TYPES = /\b(Battle|Room)\b/;

/**
 * Whether the shown image is printed sideways, so the card lies landscape
 * when untapped. Scryfall has no flag for this, and its images are all
 * portrait, with these cards printed sideways in them; this goes by layout and
 * type line: battle fronts, Rooms, classic split cards and planes. Aftermath split cards are printed upright.
 */
export function isLandscape(card: BoardCard): boolean {
  return isLandscapeFace(card.scryfallInfo, card.flipped);
}

/** `isLandscape` for Scryfall data: its front, or with `flipped`, its back. */
export function isLandscapeFace(info: ScryfallCard, flipped = false): boolean {
  if (flipped) {
    const back = backFace(info);
    return !!back && LANDSCAPE_TYPES.test(back.type_line ?? '');
  }
  if (info.layout === 'planar') return true;
  if (info.layout === 'split') return !info.keywords?.includes('Aftermath');
  const front = backFace(info) ? info.card_faces?.[0] : undefined;
  return LANDSCAPE_TYPES.test(front?.type_line ?? info.type_line ?? '');
}

const ROOM_TYPE = /\bRoom\b/;
const BATTLE_TYPE = /\bBattle\b/;

/** Whether the face the card shows is a battle (#272). */
export function isBattle(card: BoardCard): boolean {
  return shownFaces(card).some((f) => BATTLE_TYPE.test(f.type_line ?? ''));
}

/** Whether it's a Room: two doors, each locked or unlocked (#145). */
export function isRoom(info: ScryfallCard): boolean {
  const faces = info.card_faces;
  return (
    faces?.length === 2 && faces.every((f) => ROOM_TYPE.test(f.type_line ?? ''))
  );
}

/** A Room's door names, first (left) door first. Empty for other cards. */
export function doorNames(card: BoardCard): string[] {
  if (!isRoom(card.scryfallInfo)) return [];
  return card.scryfallInfo.card_faces!.map((f) => f.name);
}

/** Whether the card can be turned 180° (Kamigawa flip cards). */
export function canTurn(card: BoardCard): boolean {
  return card.scryfallInfo.layout === 'flip';
}

/**
 * The faces whose text the card shows. A double-faced card shows the face
 * that's up; split, adventure and flip cards print all their halves on one
 * side. A face-down single-faced card shows only the standard back: none.
 */
export function shownFaces(card: BoardCard): ScryfallCardFace[] {
  const info = card.scryfallInfo;
  if (backFace(info)) return [info.card_faces![card.flipped ? 1 : 0]!];
  if (card.flipped) return [];
  return info.card_faces?.length ? [...info.card_faces] : [info];
}

/**
 * One way a card can lie: which face is up, and whether it's turned 180°.
 * On-deck previews each one a card has (#266).
 */
export interface CardAspect {
  flipped: boolean;
  turned: boolean;
  /**
   * An adventure card's Adventure, printed beside its creature on the same
   * face (#271), or a split card's second half. Set only when true.
   */
  spell?: boolean;
  /** Both halves of a split card with fuse, cast together. Set only when true. */
  fused?: boolean;
}

export const FRONT_ASPECT: Readonly<CardAspect> = Object.freeze({
  flipped: false,
  turned: false,
});

const sameAspect = (a: CardAspect, b: CardAspect) =>
  a.flipped === b.flipped &&
  a.turned === b.turned &&
  !a.spell === !b.spell &&
  !a.fused === !b.fused;

/**
 * Whether it's an adventure card, whose Adventure is a spell printed beside
 * its creature and cast instead of it (#271). A prepare card's spell is cast
 * only as a copy, from exile, while its creature is prepared: the card itself
 * only ever casts as its creature.
 */
const isAdventure = (info: ScryfallCard) =>
  info.layout === 'adventure' && !!info.card_faces?.[1];

/**
 * Whether it's a split card of two spells, which casts one half or, with
 * fuse, both (#271). Not a Room, whose halves are doors.
 */
const isSplitSpell = (info: ScryfallCard) =>
  info.layout === 'split' &&
  info.card_faces?.length === 2 &&
  info.card_faces.every((face) => SPELL_TYPES.test(face.type_line ?? ''));

const fuses = (info: ScryfallCard) =>
  isSplitSpell(info) && !!info.keywords?.includes('Fuse');

/**
 * Every aspect the card has, in the order On-deck steps through them: the
 * front, turned (flip cards), then the back (double-faced cards), turned.
 * Split and adventure cards have only their front: which half they cast is
 * asked as they're cast (`castChoices`), as a Room asks which door opens.
 */
export function cardAspects(info: ScryfallCard): CardAspect[] {
  const turns = info.layout === 'flip';
  const sides = backFace(info) ? [false, true] : [false];
  return sides.flatMap((flipped) =>
    turns
      ? [
          { flipped, turned: false },
          { flipped, turned: true },
        ]
      : [{ flipped, turned: false }],
  );
}

/** Whether casting the card asks which half (`castChoices`) first (#271). */
export const asksHalf = (info: ScryfallCard) =>
  isSplitSpell(info) || isAdventure(info);

/**
 * What a split or adventure card can cast (#271), for the window that asks:
 * each half (an adventure card's creature, then its Adventure), then both
 * if it has fuse. Empty for any other card.
 */
export function castChoices(
  info: ScryfallCard,
): { name: string; cost: string; aspect: CardAspect }[] {
  if (!asksHalf(info)) return [];
  const [first, second] = info.card_faces!;
  return [
    {
      name: first!.name,
      cost: first!.mana_cost ?? '',
      aspect: { ...FRONT_ASPECT },
    },
    {
      name: second!.name,
      cost: second!.mana_cost ?? '',
      aspect: { ...FRONT_ASPECT, spell: true },
    },
    ...(fuses(info)
      ? [
          {
            name: 'Both halves',
            cost: (first!.mana_cost ?? '') + (second!.mana_cost ?? ''),
            aspect: { ...FRONT_ASPECT, fused: true },
          },
        ]
      : []),
  ];
}

/** The aspect after `current`, wrapping to the front. */
export function nextAspect(
  info: ScryfallCard,
  current: CardAspect,
): CardAspect {
  const aspects = cardAspects(info);
  const at = aspects.findIndex((a) => sameAspect(a, current));
  return aspects[(at + 1) % aspects.length] ?? { ...FRONT_ASPECT };
}

/**
 * Layouts that can be cast on their back: a modal double-faced card's back is
 * its own spell, and a reversible card is the same card either way. An
 * allow-list, so a layout Scryfall adds later casts face up.
 */
const CASTS_EITHER_SIDE = new Set(['modal_dfc', 'reversible_card']);

/**
 * The aspect a card previewed in `previewed` is cast in: its back where the
 * card can be cast on it, else face up, and its spell half as previewed.
 * Never turned: a flip card enters upright, and only its own ability turns
 * it.
 */
export function castAspect(
  info: ScryfallCard,
  previewed: CardAspect,
): CardAspect {
  const back =
    previewed.flipped &&
    !!backFace(info) &&
    CASTS_EITHER_SIDE.has(info.layout!);
  const spell = !!previewed.spell && asksHalf(info);
  const fused = !!previewed.fused && fuses(info);
  return {
    flipped: back,
    turned: false,
    ...(spell && { spell }),
    ...(fused && { fused }),
  };
}

const SPELL_TYPES = /\b(Instant|Sorcery)\b/;

/**
 * The spell an aspect casts, if it casts one rather than a permanent (#271):
 * an adventure card's Adventure, either half of a split card (or both,
 * fused), or the instant or sorcery back of a modal double-faced card.
 * `adventure` when the spell is an Adventure, which exiles the card instead
 * of putting it in the graveyard.
 */
export function spellHalf(
  info: ScryfallCard,
  aspect: CardAspect,
): { name: string; adventure: boolean } | undefined {
  if (isSplitSpell(info)) {
    const [first, second] = info.card_faces!;
    const name = aspect.fused
      ? `${first!.name} and ${second!.name}`
      : (aspect.spell ? second : first)!.name;
    return { name, adventure: false };
  }
  if (aspect.spell && isAdventure(info))
    return { name: info.card_faces![1]!.name, adventure: true };
  const back = aspect.flipped && info.layout === 'modal_dfc' && backFace(info);
  if (back && SPELL_TYPES.test(back.type_line ?? ''))
    return { name: back.name, adventure: false };
  return undefined;
}

/**
 * The warning for a token cast to the board as its spell half (#271): a copy
 * of a spell usually stops existing, but something may have made it a
 * permanent, so it lands anyway.
 */
export function spellHalfWarning(half: { name: string; adventure: boolean }) {
  return {
    title: `Cast ${half.name} to the board`,
    description: half.adventure
      ? "A copy usually stops existing instead of going on an adventure. It's on the board in case something keeps it."
      : "A copy of an instant or sorcery usually stops existing as it resolves. It's on the board in case something keeps it.",
  };
}

/** What stepping from `current` to `next` does, for the button's label. */
export function aspectStepLabel(current: CardAspect, next: CardAspect): string {
  if (next.flipped !== current.flipped)
    return next.flipped ? 'Show back side' : 'Show front side';
  return next.turned ? 'Turn upside down' : 'Turn right side up';
}

/**
 * The face whose text a card shows in `aspect`, or undefined for the card's
 * own (front) text: the back face of a double-faced card, or the turned half
 * of a flip card, which text shows upright.
 */
export function aspectFace(
  info: ScryfallCard,
  aspect: CardAspect,
): number | undefined {
  if (aspect.flipped && backFace(info)) return 1;
  if (aspect.spell && isAdventure(info)) return 1;
  if (aspect.turned && info.layout === 'flip' && info.card_faces?.[1]) return 1;
  return undefined;
}
