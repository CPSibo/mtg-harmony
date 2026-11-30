/** The tour's steps, in order (#110). */
export type TourStepId = 'onDeck' | 'board' | 'card' | 'menu';

export interface TourStep {
  id: TourStepId;
  /** One short line on what the step shows, for a finger or a mouse. */
  text: (touch: boolean) => string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'onDeck',
    text: () => 'On-deck fetches random cards. Cast them to the board.',
  },
  {
    id: 'board',
    text: (touch) =>
      touch
        ? 'Drag to pan, pinch to zoom. Drag cards to move them.'
        : 'Drag to pan, scroll to zoom. Drag cards to move them.',
  },
  {
    id: 'card',
    text: (touch) =>
      touch
        ? "Use a card's buttons, or double-tap it for more."
        : 'Hover a card for its buttons, or double-click it for more.',
  },
  {
    id: 'menu',
    text: () => 'Settings, a new game, and this tour live here.',
  },
];
