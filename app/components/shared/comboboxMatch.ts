/**
 * The command palette's matcher (#307): case-insensitive, by word prefix and
 * substring. Palette items are app commands, a few dozen at most, so a plain
 * scan beats a fuzzy index.
 */

/** Where a match is in a text, `end` exclusive. */
export interface MatchRange {
  start: number;
  end: number;
}

export interface ItemMatch {
  /** Lower is better: see `RANK`. */
  rank: number;
  label: MatchRange[];
  description: MatchRange[];
}

/** How good a match is, best first. */
const RANK = {
  exact: 0,
  prefix: 1,
  wordPrefix: 2,
  substring: 3,
  descriptionWord: 4,
  descriptionSubstring: 5,
  /** Several words, each somewhere in the label or description. */
  words: 6,
} as const;

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/**
 * Where `query` is in `text` (both lower case): at the start of a word if it
 * is anywhere, else the first place, else nowhere.
 */
function find(text: string, query: string) {
  let first: number | undefined;
  for (
    let at = text.indexOf(query);
    at !== -1;
    at = text.indexOf(query, at + 1)
  ) {
    if (!isWordChar(text[at - 1])) return { at, word: true };
    first ??= at;
  }
  return first === undefined ? undefined : { at: first, word: false };
}

const range = (at: number, length: number): MatchRange => ({
  start: at,
  end: at + length,
});

/** Matches `query` against an item's label and description. */
export function matchText(
  query: string,
  label: string,
  description = '',
): ItemMatch | undefined {
  const q = query.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!q) return { rank: RANK.exact, label: [], description: [] };
  const l = label.toLowerCase();
  const d = description.toLowerCase();

  const inLabel = find(l, q);
  if (inLabel) {
    const rank =
      l === q
        ? RANK.exact
        : inLabel.at === 0
          ? RANK.prefix
          : inLabel.word
            ? RANK.wordPrefix
            : RANK.substring;
    return { rank, label: [range(inLabel.at, q.length)], description: [] };
  }
  const inDescription = find(d, q);
  if (inDescription)
    return {
      rank: inDescription.word
        ? RANK.descriptionWord
        : RANK.descriptionSubstring,
      label: [],
      description: [range(inDescription.at, q.length)],
    };

  const words = q.split(' ');
  if (words.length < 2) return undefined;
  const match: ItemMatch = { rank: RANK.words, label: [], description: [] };
  for (const word of words) {
    const at = find(l, word);
    if (at) {
      match.label.push(range(at.at, word.length));
      continue;
    }
    const atD = find(d, word);
    if (!atD) return undefined;
    match.description.push(range(atD.at, word.length));
  }
  match.label.sort((a, b) => a.start - b.start);
  match.description.sort((a, b) => a.start - b.start);
  return match;
}

export interface MatchableItem {
  label: string;
  description?: string;
}

export interface MatchableGroup<T> {
  id: string;
  items: T[];
  /** Already searched elsewhere (Add Card's results are Scryfall's): kept as is. */
  ignoreFilter?: boolean;
}

export interface FilteredGroup<T, G> {
  group: G;
  items: { item: T; match: ItemMatch | undefined }[];
}

/**
 * The groups' items that match `query`, best first within each group, and
 * the groups ordered by their best item. Ties keep their order, so an empty
 * query keeps everything as it was. Groups left empty are left out.
 */
export function filterGroups<G extends MatchableGroup<MatchableItem>>(
  groups: G[],
  query: string,
): FilteredGroup<G['items'][number], G>[] {
  type T = G['items'][number];
  const ranked = groups.map((group) => {
    if (group.ignoreFilter)
      return {
        best: RANK.exact,
        group,
        items: group.items.map((item) => ({ item, match: undefined })),
      };
    const items = group.items
      .map((item) => ({
        item,
        match: matchText(query, item.label, item.description),
      }))
      .filter((i): i is { item: T; match: ItemMatch } => !!i.match)
      .sort((a, b) => a.match.rank - b.match.rank);
    return { best: items[0]?.match.rank ?? Infinity, group, items };
  });
  return ranked
    .filter((g) => g.items.length)
    .sort((a, b) => a.best - b.best)
    .map(({ group, items }) => ({ group, items }));
}

/** `text` cut into runs, marked where `ranges` (sorted, apart) cover it. */
export function segments(text: string, ranges: MatchRange[]) {
  const runs: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const { start, end } of ranges) {
    if (start > at) runs.push({ text: text.slice(at, start), mark: false });
    if (end > Math.max(start, at))
      runs.push({ text: text.slice(Math.max(start, at), end), mark: true });
    at = Math.max(at, end);
  }
  if (at < text.length) runs.push({ text: text.slice(at), mark: false });
  return runs;
}
