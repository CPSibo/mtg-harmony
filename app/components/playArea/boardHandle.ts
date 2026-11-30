import { shallowRef } from 'vue';
import type { BoardCard } from '~/types/PlayArea';

/** The board's pan and zoom: its translation in screen pixels, and scale. */
export interface BoardView {
  x: number;
  y: number;
  scale: number;
}

/** What the tour (#110) needs of the board, which keeps these to itself. */
export interface BoardHandle {
  showDetails(card: BoardCard): void;
  closeDetails(): void;
  detailsOpen(): boolean;
  view(): BoardView;
  /** Slides to a view, so it isn't disorienting. */
  glideTo(view: BoardView): void;
}

/** The board, while it's mounted. */
export const boardHandle = shallowRef<BoardHandle | null>(null);
