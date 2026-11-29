import type { ScryfallCard } from '~/types/Scryfall';
import { RATE_LIMIT_COOLDOWN_MS, scryfallFetch } from './scryfallFetch';

const SCRYFALL_ENDPOINT =
  'https://api.scryfall.com/cards/random?q=-t:land+game:paper';

function isRateLimitError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const status = err as { status?: unknown; statusCode?: unknown };
  return status.status === 429 || status.statusCode === 429;
}

/** An HTTP error response, carrying its status so callers can spot a 429. */
class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Scryfall responded with HTTP ${status}`);
  }
}

/**
 * Fetches one random card, throwing an `HttpError` for any non-2xx response.
 * Spaced from every other Scryfall request by `scryfallFetch`.
 */
async function getRandomCard(signal?: AbortSignal): Promise<ScryfallCard> {
  const response = await scryfallFetch(SCRYFALL_ENDPOINT, { signal });
  if (!response.ok) throw new HttpError(response.status);
  return (await response.json()) as ScryfallCard;
}

/**
 * Fetches one card by its Scryfall ID, such as what two meld halves meld into
 * (#143). Shares the rate limit with every other fetch here; throws an
 * `HttpError` for any non-2xx response.
 */
export async function fetchCardById(id: string): Promise<ScryfallCard> {
  const response = await scryfallFetch(
    `https://api.scryfall.com/cards/${encodeURIComponent(id)}`,
  );
  if (!response.ok) throw new HttpError(response.status);
  return (await response.json()) as ScryfallCard;
}

export function useScryfall() {
  async function fetchOne(signal?: AbortSignal): Promise<ScryfallCardResponse> {
    let response = await getRandomCard(signal);

    // Retry once if the card has no usable image (e.g. image_status 'missing').
    if (!hasUsableImage(response)) {
      response = await getRandomCard(signal);

      if (!hasUsableImage(response)) {
        throw new Error('Fetched card has no image');
      }
    }

    return {
      data: response,
      date: new Date(),
    };
  }

  async function fetch(): Promise<ScryfallCardResponse | string | null> {
    try {
      return await fetchOne();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unknown error fetching card';

      return message;
    }
  }

  /**
   * Fetches `n` cards, yielding each as soon as it's ready. Individual
   * errors are yielded as strings (matching `fetch`'s error shape) rather
   * than throwing, so one bad card doesn't kill the stream. A 429 is
   * treated specially: retry its slot once, which `scryfallFetch` holds
   * for Scryfall's cooldown, and if that's rate limited too, stop entirely
   * rather than keep hammering an endpoint that's already flagged us.
   * Aborting `signal` cancels the request under way or waiting, and ends
   * the stream without an error.
   */
  async function* fetchMany(
    n: number,
    signal?: AbortSignal,
  ): AsyncGenerator<ScryfallCardResponse | string, void, unknown> {
    let fetched = 0;
    let rateLimitedOnce = false;

    while (fetched < n) {
      try {
        const result = await fetchOne(signal);
        yield result;
        fetched++;
        rateLimitedOnce = false; // reset once we successfully get through
      } catch (err) {
        if (signal?.aborted) return;

        if (isRateLimitError(err)) {
          if (rateLimitedOnce) {
            yield 'Rate limited again after cooldown; stopping to avoid a temporary ban.';
            return;
          }

          rateLimitedOnce = true;
          yield `Rate limited by Scryfall; pausing ${RATE_LIMIT_COOLDOWN_MS / 1000}s before retrying...`;
          continue; // retry this slot, don't count it against n
        }

        const message =
          err instanceof Error ? err.message : 'Unknown error fetching card';
        yield message;
        fetched++;
      }
    }
  }

  return { fetch, fetchMany };
}

/**
 * Returns the best available image URI for a card, preferring border_crop, then normal, then small.
 * Double-faced cards have their images on each face, so they show the front.
 * Returns null when no usable image exists.
 */
export function pickImageUri(card: ScryfallCard): string | null {
  const images = card.image_uris ?? card.card_faces?.[0]?.image_uris;
  return images?.border_crop ?? images?.normal ?? images?.small ?? null;
}

/** Returns true when the card has at least one usable image URI. */
function hasUsableImage(card: ScryfallCard): boolean {
  return pickImageUri(card) !== null;
}

export interface ScryfallCardResponse {
  data: ScryfallCard;
  date: Date;
}

export interface ScryfallCardSearchResponse {
  data: ScryfallCard[];
}
