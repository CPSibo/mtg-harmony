import { scryfallFetch } from '~/composables/scryfallFetch';
import type { ScryfallCard } from '~/types/Scryfall';

/**
 * The tour's demo cards (#110): Jeskai Student (Khans of Tarkir #14), cast
 * from On-deck, and Excalibur, Sword of Eden (Assassin's Creed #169), cast
 * quietly to be attached to it.
 */
export const DEMO_CARDS = {
  student: { set: 'ktk', number: '14' },
  sword: { set: 'acr', number: '169' },
} as const;

export type DemoCards = Record<keyof typeof DEMO_CARDS, ScryfallCard>;

async function fetchCard(set: string, number: string): Promise<ScryfallCard> {
  const response = await scryfallFetch(
    `https://api.scryfall.com/cards/${set}/${number}`,
  );
  if (!response.ok)
    throw new Error(`Scryfall responded with HTTP ${response.status}`);
  return (await response.json()) as ScryfallCard;
}

/**
 * Fetches both demo cards through the app's shared, rate-limited line.
 * Throws if either fails.
 */
export async function fetchDemoCards(): Promise<DemoCards> {
  const [student, sword] = await Promise.all([
    fetchCard(DEMO_CARDS.student.set, DEMO_CARDS.student.number),
    fetchCard(DEMO_CARDS.sword.set, DEMO_CARDS.sword.number),
  ]);
  return { student, sword };
}
