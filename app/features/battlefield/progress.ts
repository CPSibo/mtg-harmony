import { shownFaces } from '~/features/battlefield/cardFaces';
import type { BoardCard } from '~/types/PlayArea';
import type { ModifierKey } from '~/types/MtgConcepts';

// Cards that move through stages printed on them (#273): a Saga's chapters, a
// Class's levels, a leveler's level counters and a Case's Solved marker. Each
// stage is a modifier, so it saves, undoes and (for real counters)
// proliferates like any other; this names where the card is.

const NUMERALS = [
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
] as const;

/** `n` in Roman numerals, as Saga chapters are printed. */
export function roman(n: number): string {
  let out = '';
  for (const [value, numeral] of NUMERALS)
    for (; n >= value; n -= value) out += numeral;
  return out;
}

const fromRoman = (numeral: string) => {
  let total = 0;
  let rest = numeral;
  for (const [value, symbol] of NUMERALS)
    while (rest.startsWith(symbol)) {
      total += value;
      rest = rest.slice(symbol.length);
    }
  return total;
};

const hasType = (card: BoardCard, type: RegExp) =>
  shownFaces(card).some((face) => type.test(face.type_line ?? ''));

const oracle = (card: BoardCard) =>
  shownFaces(card)
    .map((face) => face.oracle_text ?? '')
    .join('\n');

/** Lines like `I —` or `II, III —`, at the start of a line. */
const CHAPTER_LINE = /^([IVX]+(?:, [IVX]+)*) —/gm;

/** How many chapters a Saga has, from its chapter markers; none otherwise. */
export function sagaChapters(card: BoardCard): number | undefined {
  if (!hasType(card, /\bSaga\b/)) return undefined;
  const chapters = [...oracle(card).matchAll(CHAPTER_LINE)].flatMap(
    ([, list]) => list!.split(', ').map(fromRoman),
  );
  return chapters.length ? Math.max(...chapters) : undefined;
}

/** A Class's highest level, from its `{cost}: Level N` lines; none otherwise. */
export function classLevels(card: BoardCard): number | undefined {
  if (!hasType(card, /\bClass\b/)) return undefined;
  const levels = [...oracle(card).matchAll(/: Level (\d+)/g)].map(([, n]) =>
    Number(n),
  );
  return Math.max(1, ...levels);
}

/**
 * The stage a card starts at as it enters: a Saga with its first lore
 * counter, a Class at level 1.
 */
export function startingProgress(card: BoardCard): [ModifierKey, number][] {
  if (sagaChapters(card)) return [['lore', 1]];
  if (classLevels(card)) return [['class-level', 1]];
  return [];
}

/**
 * What a progress badge shows instead of a count: `II / III` for a Saga's
 * lore counters, `2 / 3` for a Class's level, `3` for level counters, and
 * nothing beside Solved's check. Undefined for a plain count.
 */
export function progressLabel(
  card: BoardCard,
  key: string,
  count: number,
): string | undefined {
  switch (key) {
    case 'lore': {
      const chapters = sagaChapters(card);
      return chapters ? `${roman(count)} / ${roman(chapters)}` : undefined;
    }
    case 'class-level': {
      const levels = classLevels(card);
      return levels ? `${count} / ${levels}` : `${count}`;
    }
    case 'level':
      return `${count}`;
    case 'solved':
      return '';
    default:
      return undefined;
  }
}

/** The badge's label for screen readers, when it isn't a plain count. */
export function progressAriaLabel(
  card: BoardCard,
  key: string,
  count: number,
): string | undefined {
  switch (key) {
    case 'lore': {
      const chapters = sagaChapters(card);
      return chapters
        ? `Lore: chapter ${roman(count)} of ${roman(chapters)}`
        : undefined;
    }
    case 'class-level': {
      const levels = classLevels(card);
      return levels
        ? `Class level ${count} of ${levels}`
        : `Class level ${count}`;
    }
    case 'level':
      return `Level ${count}`;
    case 'solved':
      return 'Solved';
    default:
      return undefined;
  }
}
