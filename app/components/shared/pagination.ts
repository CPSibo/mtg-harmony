/**
 * The page numbers a pagination shows (#309): `siblings` either side of the
 * current page, the window kept whole at the ends, with no ellipses. Reka
 * UI's range without edges, which `UPagination` used.
 */
export function pageRange(
  current: number,
  count: number,
  siblings = 2,
): number[] {
  const length = 2 * siblings + 1;
  const range = (from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => from + i);
  if (count < length) return range(1, count);
  if (current <= siblings + 1) return range(1, length);
  if (count - current <= siblings) return range(count - length + 1, count);
  return range(current - siblings, current + siblings);
}
