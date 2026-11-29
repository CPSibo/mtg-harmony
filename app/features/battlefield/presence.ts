import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';

/**
 * Where a board card is (#270). Nearly always on the battlefield; an
 * adventure card cast as its Adventure is on an adventure, in exile, and can
 * be cast as a creature later. Not a zone system: each value is its own
 * decision, and only what a mechanic needs is here.
 */
export type Presence = 'battlefield' | 'adventure';

/** Where the card is: unset is on the battlefield. */
export function presenceOf(card: BoardCard): Presence {
  return card.presence ?? 'battlefield';
}

/** Whether the card is a permanent on the battlefield, so actions apply. */
export function onBattlefield(card: BoardCard): boolean {
  return presenceOf(card) === 'battlefield';
}

const REASONS: Record<Exclude<Presence, 'battlefield'>, string> = {
  adventure: 'On an adventure: cast it as a creature first',
};

/**
 * Why a battlefield action (tapping, counters, attaching, custom P/T) is off
 * for the card, for the disabled control's tooltip; undefined when it's on
 * the battlefield. The one gate those actions go through.
 */
export function offBattlefieldReason(card: BoardCard): string | undefined {
  const presence = presenceOf(card);
  return presence === 'battlefield' ? undefined : REASONS[presence];
}

/** Whether the card has an Adventure to go on (Scryfall layout `adventure`). */
export function hasAdventure(info: ScryfallCard): boolean {
  return info.layout === 'adventure';
}
