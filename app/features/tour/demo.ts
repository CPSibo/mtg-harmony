import { scryfallFetch } from '~/composables/scryfallFetch';
import type { ScryfallCard } from '~/types/Scryfall';

/** The tour's demo card (#110): Jeskai Student, Khans of Tarkir #14. */
export const DEMO_CARD = { set: 'ktk', number: '14' } as const;

/**
 * Fetches the demo card through the app's shared, rate-limited line.
 * Throws for any non-2xx response.
 */
export async function fetchDemoCard(): Promise<ScryfallCard> {
  const response = await scryfallFetch(
    `https://api.scryfall.com/cards/${DEMO_CARD.set}/${DEMO_CARD.number}`,
  );
  if (!response.ok)
    throw new Error(`Scryfall responded with HTTP ${response.status}`);
  return (await response.json()) as ScryfallCard;
}
