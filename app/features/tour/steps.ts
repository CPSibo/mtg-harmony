/** The tour's steps, in order (#110). */
export type TourStepId =
  | 'onDeckButton'
  | 'cast'
  | 'board'
  | 'cardButtons'
  | 'detailsButton'
  | 'details'
  | 'attach'
  | 'menuButton'
  | 'menu';

export interface TourStep {
  id: TourStepId;
  /** One short line on what the step shows, for a finger or a mouse. */
  text: (touch: boolean) => string;
}

export const TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'onDeckButton',
    text: () => 'Open On-deck to see your next card.',
  },
  {
    id: 'cast',
    text: () => 'Cast it to the board, or drag it there.',
  },
  {
    id: 'board',
    text: (touch) =>
      touch
        ? 'Try it: drag to pan, pinch to zoom.'
        : 'Try it: drag to pan, scroll to zoom.',
  },
  {
    id: 'cardButtons',
    // On a touch screen they always show.
    text: (touch) =>
      touch
        ? 'Each card has buttons beside it: tap, details, copy and remove.'
        : 'Hover a card to show its buttons: tap, details, copy and remove.',
  },
  {
    id: 'detailsButton',
    text: (touch) =>
      `Open its details, or double-${touch ? 'tap' : 'click'} the card.`,
  },
  {
    id: 'details',
    text: () =>
      'Counters, keywords and more. Attach to… puts it on another card.',
  },
  {
    id: 'attach',
    text: (touch) =>
      `${touch ? 'Tap' : 'Click'} the card to attach to. Or drag one card onto another.`,
  },
  {
    id: 'menuButton',
    text: () => 'Use the app menu for settings and more.',
  },
  {
    id: 'menu',
    text: () => 'Restart the tour from here.',
  },
];
