import { shownFaces } from '~/features/battlefield/cardFaces';
import type { BoardCard, CustomPt, PtValue } from '~/types/PlayArea';

const LETTERS: readonly PtValue[] = ['X', 'x', '*'];

/** Whether `value` is a custom power or toughness the app can show. */
export function isPtValue(value: unknown): value is PtValue {
  return Number.isInteger(value) || LETTERS.includes(value as PtValue);
}

/**
 * A printed power or toughness as a custom one: numbers rounded to whole
 * ones (a few cards print fractions), and X, x or * kept. A value built on
 * one of them (1+*, X+1) becomes that letter; anything else ('?', '∞'),
 * or none, is undefined.
 */
export function parsePt(raw: string | undefined): PtValue | undefined {
  if (raw === undefined) return undefined;
  const text = raw.trim().replace('½', '.5');
  if (/^[+-]?\d*\.?\d+$/.test(text)) return Math.round(Number(text)) || 0;
  for (const letter of LETTERS)
    if (text.includes(letter as string)) return letter;
  return undefined;
}

/**
 * What someone typed as a custom power or toughness: a whole number, with an
 * optional sign (a typographic minus too), or X, x or *. Anything else is
 * undefined.
 */
export function parsePtInput(raw: string): PtValue | undefined {
  const text = raw.trim().replace('−', '-');
  if (LETTERS.includes(text as PtValue)) return text as PtValue;
  if (!/^[+-]?\d+$/.test(text)) return undefined;
  return Number(text) || 0;
}

/** `value` moved by `delta`; X and * stay as they are. */
export function stepPt(value: PtValue, delta: number): PtValue {
  return typeof value === 'number' ? value + delta : value;
}

/**
 * A number to go back to from X or *: the card's printed value for `part` when
 * that's a number, else 1.
 */
export function printedNumber(
  card: BoardCard,
  part: 'power' | 'toughness',
): number {
  const value = startingPt(card)[part];
  return typeof value === 'number' ? value : 1;
}

/**
 * Where custom P/T starts: the power and toughness of the face that's up
 * (the first face with them, on a split or adventure card), or 1/1 for a
 * card without them, which is most often what a card that becomes a
 * creature is.
 */
export function startingPt(card: BoardCard): CustomPt {
  const face = shownFaces(card).find(
    (f) => f.power !== undefined && f.toughness !== undefined,
  );
  return {
    power: parsePt(face?.power) ?? 1,
    toughness: parsePt(face?.toughness) ?? 1,
  };
}
