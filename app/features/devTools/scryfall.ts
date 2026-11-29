import { scryfallFetch } from '~/composables/scryfallFetch';
import type { ScryfallCard } from '~/types/Scryfall';

/**
 * How the dev toolbox looks a card up (#268): a random card matching a
 * Scryfall query, or one card by its exact name.
 */
export type DevLookup = 'query' | 'name';

/**
 * One card from Scryfall, through the app's shared rate-limited line.
 * Throws with Scryfall's own explanation when it has one, such as "No cards
 * found".
 */
export async function fetchDevCard(
  kind: DevLookup,
  text: string,
): Promise<ScryfallCard> {
  const url =
    kind === 'query'
      ? `https://api.scryfall.com/cards/random?q=${encodeURIComponent(text.trim())}`
      : `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(text.trim())}`;
  const response = await scryfallFetch(url);
  const body = (await response.json().catch(() => null)) as
    (ScryfallCard & { object?: string; details?: string }) | null;
  if (!response.ok || !body || body.object === 'error')
    throw new Error(
      body?.details ?? `Scryfall responded with HTTP ${response.status}`,
    );
  return body;
}

/**
 * One-click lookups for testing how each kind of card looks and casts: each
 * fetches a random card of that layout or type, so repeated clicks vary.
 */
export const QUICK_PICKS: readonly { label: string; query: string }[] = [
  { label: 'MDFC', query: 'is:mdfc' },
  { label: 'Transform', query: 'layout:transform -t:battle' },
  { label: 'Split', query: 'layout:split' },
  { label: 'Flip', query: 'layout:flip' },
  { label: 'Adventure', query: 'layout:adventure' },
  { label: 'Meld', query: 'layout:meld' },
  { label: 'Creature', query: 't:creature layout:normal' },
  { label: 'Land', query: 't:land layout:normal' },
  { label: 'Prepared', query: 'layout:prepare' },
  { label: 'Saga', query: 't:saga' },
  { label: 'Battle', query: 't:battle' },
  { label: 'Token', query: 't:token' },
].map((pick) => ({ ...pick, query: `${pick.query} game:paper` }));
