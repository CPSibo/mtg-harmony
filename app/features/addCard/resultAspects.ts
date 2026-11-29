import { ref } from 'vue';
import { cardData } from '~/features/battlefield/boardCard';
import {
  FRONT_ASPECT,
  aspectStepLabel,
  cardAspects,
  isLandscape,
  nextAspect,
  shownImageUri,
  spellHalf,
  type CardAspect,
} from '~/features/battlefield/cardFaces';
import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';

/**
 * The side each Add Card result is shown on (#274), stepped like On-deck's
 * (#266). Add Card mirrors a physical card, which can lie on any of its
 * aspects, so it adds the card as shown, where On-deck's casts are limited
 * to what a cast allows (`castAspect`).
 */
export function useResultAspects() {
  // Only the results stepped off their front; the rest are on it.
  const stepped = ref<Record<string, CardAspect>>({});

  const aspectOf = (card: ScryfallCard): CardAspect =>
    stepped.value[card.id] ?? FRONT_ASPECT;

  const hasAspects = (card: ScryfallCard) => cardAspects(card).length > 1;

  const step = (card: ScryfallCard) => {
    stepped.value[card.id] = nextAspect(card, aspectOf(card));
  };

  const stepLabel = (card: ScryfallCard) =>
    aspectStepLabel(aspectOf(card), nextAspect(card, aspectOf(card)));

  // The result as a board card on its aspect, for the board's image rules.
  const preview = (card: ScryfallCard): BoardCard => ({
    id: card.id,
    scryfallInfo: cardData(card),
    modifiers: new Map(),
    tapped: false,
    faceNumber: 0,
    ...aspectOf(card),
  });

  const imageOf = (card: ScryfallCard) => shownImageUri(preview(card));
  const landscapeOf = (card: ScryfallCard) => isLandscape(preview(card));

  /**
   * The spell the result is added as, if it's been stepped to one: a modal
   * double-faced card's instant or sorcery back. Split and adventure cards
   * don't step, so their halves need no note.
   */
  const noteOf = (card: ScryfallCard) => {
    if (!stepped.value[card.id]) return undefined;
    const half = spellHalf(card, aspectOf(card));
    return half && `Adds ${half.name}`;
  };

  const reset = () => (stepped.value = {});

  return {
    aspectOf,
    hasAspects,
    step,
    stepLabel,
    imageOf,
    landscapeOf,
    noteOf,
    reset,
  };
}
