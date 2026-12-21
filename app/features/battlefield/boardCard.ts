import { pickImageUri } from '~/composables/useScryfall';
import { isRoom, shownFaces } from '~/features/battlefield/cardFaces';
import { isPtValue } from '~/features/battlefield/customPt';
import { startingProgress } from '~/features/battlefield/progress';
import { isModifierKey, isSigned, type ModifierKey } from '~/types/MtgConcepts';
import type { BoardCard } from '~/types/PlayArea';
import type {
  ScryfallCard,
  ScryfallImageUris,
  ScryfallRelatedCard,
} from '~/types/Scryfall';
import { randomUUID } from '~/utils/randomUUID';
import { markRaw } from 'vue';

/**
 * Only the Scryfall fields the app uses (`ScryfallCard`), frozen and kept out
 * of Vue reactivity: they never change, and the full API response is large,
 * so deep watchers and saves would otherwise walk all of it. Data already
 * through here comes back as is.
 */
export function cardData(card: ScryfallCard): ScryfallCard {
  if (Object.isFrozen(card)) return card;
  const front = (face: NonNullable<ScryfallCard['card_faces']>[number]) =>
    Object.freeze(
      pick({
        name: face.name,
        mana_cost: face.mana_cost,
        type_line: face.type_line,
        oracle_text: face.oracle_text,
        power: face.power,
        toughness: face.toughness,
        loyalty: face.loyalty,
        defense: face.defense,
        image_uris: images(face.image_uris),
      }),
    );
  const data = pick({
    id: card.id,
    oracle_id: card.oracle_id,
    name: card.name,
    mana_cost: card.mana_cost,
    type_line: card.type_line,
    oracle_text: card.oracle_text,
    power: card.power,
    toughness: card.toughness,
    loyalty: card.loyalty,
    defense: card.defense,
    layout: card.layout,
    keywords: card.keywords?.length
      ? Object.freeze([...card.keywords])
      : undefined,
    color_identity:
      card.color_identity && Object.freeze([...card.color_identity]),
    card_faces: card.card_faces && Object.freeze(card.card_faces.map(front)),
    image_status: card.image_status,
    image_uris: images(card.image_uris),
    scryfall_uri: card.scryfall_uri,
    all_parts: relatedParts(card.all_parts),
  }) as ScryfallCard;
  return Object.freeze(markRaw(data));
}

const KEPT_COMPONENTS: readonly string[] = [
  'meld_part',
  'meld_result',
  'token',
];

/**
 * The meld parts and tokens of `all_parts` (#143, #203), frozen, or nothing on
 * cards with neither.
 */
function relatedParts(parts: readonly ScryfallRelatedCard[] | undefined) {
  const kept = parts?.filter((p) => KEPT_COMPONENTS.includes(p.component));
  if (!kept?.length) return undefined;
  return Object.freeze(
    kept.map(({ id, component, name, type_line }) =>
      Object.freeze(pick({ id, component, name, type_line })),
    ),
  );
}

/** The image sizes the app uses, frozen. */
function images(uris: ScryfallImageUris | undefined) {
  return (
    uris &&
    Object.freeze(
      pick({
        border_crop: uris.border_crop,
        normal: uris.normal,
        small: uris.small,
      }),
    )
  );
}

/** `value` without its undefined fields, so absent stays absent. */
function pick<T extends object>(value: T): T {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== undefined),
  ) as T;
}

/** Escapes `text` for use inside a regular expression. */
const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether the card says it enters prepared (#146), as preparation cards can:
 * "This creature enters prepared." Read from the card's text and its first
 * face's, with the card's own name standing for "this": "this" or the name,
 * then "enters prepared" later in the same sentence. So "if this creature
 * was kicked, it enters prepared" counts, but "another creature enters
 * prepared" and a later sentence's "becomes prepared" don't.
 */
export function entersPrepared(card: ScryfallCard): boolean {
  // Legends go by the part before the comma: "Jadzi enters prepared".
  const names = [card.name, card.card_faces?.[0]?.name]
    .filter((n): n is string => !!n)
    .flatMap((n) => [n, n.split(',')[0]!.trim()])
    .map(escapeRegExp);
  const subject = ['this', ...names].join('|');
  const pattern = new RegExp(
    `\\b(?:${subject})\\b[^.\\n]*\\benters prepared\\b`,
    'i',
  );
  return [card.oracle_text, card.card_faces?.[0]?.oracle_text].some(
    (text) => !!text && pattern.test(text),
  );
}

const PREPARED: ModifierKey = 'prepared';

/**
 * Whether the card is a token (#269): anything but a mirrored physical card.
 * A token that leaves the battlefield stops existing, and tokens can't meld.
 */
export function isToken(card: BoardCard): boolean {
  return !card.physical;
}

/** Whether a Scryfall printing is a token, such as Add Card's Tokens. */
export function isTokenPrinting(info: ScryfallCard): boolean {
  return (
    info.layout === 'token' ||
    info.layout === 'double_faced_token' ||
    /\bToken\b/.test(info.type_line ?? '')
  );
}

/**
 * A new card instance for a Scryfall card: untapped, no modifiers (but
 * Prepared, for a card that enters prepared, and a Saga's or Class's first
 * stage), in no stack. Every call gets its own ID, so copies of the same token stay apart.
 * The Scryfall ID stays on `scryfallInfo.id`. A Room starts with both doors
 * locked, as one that enters without being cast does (#145).
 */
export function createBoardCard(
  card: ScryfallCard,
  flipped = false,
): BoardCard {
  const scryfallCard = cardData(card);
  const created: BoardCard = {
    ...(isRoom(scryfallCard) && { lockedDoors: [0, 1] }),
    id: randomUUID(),
    scryfallInfo: scryfallCard,
    modifiers: new Map<ModifierKey, number>(
      !flipped && entersPrepared(scryfallCard) ? [[PREPARED, 1]] : [],
    ),
    tapped: false,
    faceNumber: 0,
    // Before the counters below, which go by the face that's up (#342).
    ...(flipped && { flipped }),
  };
  setPrintedCounters(created);
  // A Saga enters with a lore counter, a Class at level 1 (#273).
  for (const [key, count] of startingProgress(created))
    created.modifiers.set(key, count);
  return created;
}

/** A printed loyalty or defense as a count; none for X, * or nothing. */
function printedCount(raw: string | undefined): number | undefined {
  const n = Number(raw);
  return raw && Number.isInteger(n) && n > 0 ? n : undefined;
}

/** The loyalty and defense printed on the face the card shows (#272). */
export function printedCounters(card: BoardCard) {
  const faces = shownFaces(card);
  return {
    loyalty: printedCount(faces.find((f) => f.loyalty)?.loyalty),
    defense: printedCount(faces.find((f) => f.defense)?.defense),
  };
}

/**
 * Gives the card the loyalty and defense counters printed on the face it
 * shows, as a planeswalker or battle enters with (#272). With `keepLoyalty`,
 * as when a permanent transforms, loyalty counters stay; defense follows the
 * new face either way, gone from a face without it.
 */
export function setPrintedCounters(card: BoardCard, keepLoyalty = false) {
  const { loyalty, defense } = printedCounters(card);
  if (!keepLoyalty && loyalty) card.modifiers.set(LOYALTY, loyalty);
  if (defense) card.modifiers.set(DEFENSE, defense);
  else card.modifiers.delete(DEFENSE);
}

const LOYALTY: ModifierKey = 'loyalty';
const DEFENSE: ModifierKey = 'defense';

/**
 * A new instance of `card` with a fresh ID, in no stack, always a token. With `keepState`, it
 * keeps the card's own counters, face number and tapped state (counters are
 * copied, not shared); without, it starts fresh like a newly cast card. Custom
 * P/T is kept either way: a copy has the same power and toughness.
 */
export function copyBoardCard(card: BoardCard, keepState: boolean): BoardCard {
  const copy = createBoardCard(card.scryfallInfo);
  // A copy is a token, even of a physical card (#269).
  copy.alwaysToken = true;
  if (card.customPt) copy.customPt = { ...card.customPt };
  if (!keepState) return copy;
  return {
    ...copy,
    tapped: card.tapped,
    faceNumber: card.faceNumber,
    flipped: card.flipped,
    turned: card.turned,
    shownAs: card.shownAs,
    ...(card.lockedDoors && { lockedDoors: [...card.lockedDoors] }),
    modifiers: new Map(card.modifiers),
  };
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object';
const isOptional = (v: unknown, type: 'boolean') =>
  v === undefined || typeof v === type;

/**
 * A card from saved data, ready to use, or null if it isn't a card this
 * version can show (#154). Its Scryfall data goes through `cardData()`;
 * counters this version doesn't know are dropped rather than the card. The
 * stack back-reference is left to the caller.
 */
export function readSavedCard(value: unknown): BoardCard | null {
  if (!isObject(value)) return null;
  const info = value.scryfallInfo;
  if (
    typeof value.id !== 'string' ||
    !isObject(info) ||
    typeof info.id !== 'string' ||
    typeof info.name !== 'string' ||
    typeof value.tapped !== 'boolean' ||
    typeof value.faceNumber !== 'number' ||
    !(value.modifiers instanceof Map) ||
    !isOptional(value.flipped, 'boolean') ||
    !isOptional(value.turned, 'boolean') ||
    !isOptional(value.physical, 'boolean') ||
    !isOptional(value.alwaysToken, 'boolean') ||
    ![undefined, 'adventure'].includes(value.presence as string) ||
    ![undefined, 'art', 'text'].includes(value.shownAs as string) ||
    !(
      value.lockedDoors === undefined ||
      (Array.isArray(value.lockedDoors) &&
        value.lockedDoors.every((door) => door === 0 || door === 1))
    )
  )
    return null;

  const card = value as unknown as BoardCard;
  try {
    card.scryfallInfo = cardData(card.scryfallInfo);
  } catch {
    return null; // Faces or images of the wrong shape.
  }
  for (const [key, count] of value.modifiers as Map<unknown, unknown>)
    if (
      !isModifierKey(key) ||
      !Number.isInteger(count) ||
      count === 0 ||
      // Only the P/T counters may be negative (#263).
      ((count as number) < 0 && !isSigned(key))
    )
      card.modifiers.delete(key as ModifierKey);
  // A malformed custom P/T costs only itself.
  if (value.customPt !== undefined) {
    const pt = value.customPt;
    if (!isObject(pt) || !isPtValue(pt.power) || !isPtValue(pt.toughness))
      card.customPt = undefined;
  }
  // Halves it can't read only cost the melded card its Unmeld (#143).
  if (value.meldedFrom !== undefined) {
    const halves = Array.isArray(value.meldedFrom)
      ? value.meldedFrom.map(readSavedCard)
      : [];
    card.meldedFrom =
      halves.length === 2 && halves.every((half) => half)
        ? (halves as [BoardCard, BoardCard])
        : undefined;
  }
  return card;
}

/** The card's front image, or '' when its printing has none. */
export function cardImage(card: BoardCard): string {
  return pickImageUri(card.scryfallInfo) ?? '';
}
