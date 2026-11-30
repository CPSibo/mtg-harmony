import type { BoardView } from '~/components/playArea/boardHandle';

/**
 * What moved the board between two frames (#110): a zoom when the scale
 * changed (a zoom moves the view too), a pan when only the position did.
 */
export function gestureBetween(
  before: BoardView,
  after: BoardView,
): 'pan' | 'zoom' | null {
  if (Math.abs(after.scale - before.scale) > 1e-3) return 'zoom';
  if (Math.abs(after.x - before.x) >= 1 || Math.abs(after.y - before.y) >= 1)
    return 'pan';
  return null;
}
