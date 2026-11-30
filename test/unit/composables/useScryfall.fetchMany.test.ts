import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scryfallFetch } from '~/composables/scryfallFetch';
import { useScryfall } from '~/composables/useScryfall';
import type { ScryfallCard } from '~/types/Scryfall';
import { makeScryfallCard } from '../fixtures/cards';

vi.mock('~/composables/scryfallFetch', () => ({
  scryfallFetch: vi.fn(),
  RATE_LIMIT_COOLDOWN_MS: 30_000,
}));

const mockedFetch = vi.mocked(scryfallFetch);
const PAUSED = 'Rate limited by Scryfall; pausing 30s before retrying...';
const STOPPED =
  'Rate limited again after cooldown; stopping to avoid a temporary ban.';

const card = (name: string) => makeScryfallCard({ name });
const imageless = (name: string) =>
  makeScryfallCard({ name, image_uris: undefined });

/** Scryfall's replies, in order: a card, or an HTTP status for an error. */
function replies(...queue: (ScryfallCard | number)[]) {
  for (const reply of queue)
    mockedFetch.mockResolvedValueOnce(
      typeof reply === 'number'
        ? new Response('{}', { status: reply })
        : new Response(JSON.stringify(reply)),
    );
}

/** What `fetchMany` yields, as card names or error messages. */
async function collect(stream: AsyncGenerator<unknown>) {
  const out: string[] = [];
  for await (const item of stream)
    out.push(
      typeof item === 'string'
        ? item
        : (item as { data: ScryfallCard }).data.name,
    );
  return out;
}

describe('useScryfall().fetchMany', () => {
  beforeEach(() => mockedFetch.mockReset());
  afterEach(() => vi.useRealTimers());

  it('yields n cards in order, each with when it was fetched', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 29) });
    replies(card('A'), card('B'));

    const results = [];
    for await (const r of useScryfall().fetchMany(2)) results.push(r);

    expect(results).toEqual([
      {
        data: expect.objectContaining({ name: 'A' }),
        date: new Date(2026, 10, 29),
      },
      {
        data: expect.objectContaining({ name: 'B' }),
        date: new Date(2026, 10, 29),
      },
    ]);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('fetches again once when a card has no image', async () => {
    replies(imageless('No art'), card('With art'));

    expect(await collect(useScryfall().fetchMany(1))).toEqual(['With art']);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('yields an error when the second card has no image either, and goes on', async () => {
    replies(imageless('X'), imageless('Y'), card('Next'));

    expect(await collect(useScryfall().fetchMany(2))).toEqual([
      'Fetched card has no image',
      'Next',
    ]);
  });

  it('yields an HTTP error in its slot and goes on', async () => {
    replies(500, card('Next'));

    expect(await collect(useScryfall().fetchMany(2))).toEqual([
      'Scryfall responded with HTTP 500',
      'Next',
    ]);
  });

  // #289: scryfallFetch itself now holds every request for the cooldown.
  it('retries the same slot after a 429, leaving the wait to scryfallFetch', async () => {
    replies(429, card('A'), card('B'));

    expect(await collect(useScryfall().fetchMany(2))).toEqual([
      PAUSED,
      'A',
      'B',
    ]);
    expect(mockedFetch).toHaveBeenCalledTimes(3);
  });

  it('stops when the retry after the cooldown is rate limited too', async () => {
    replies(429, 429, card('Never fetched'));

    expect(await collect(useScryfall().fetchMany(3))).toEqual([
      PAUSED,
      STOPPED,
    ]);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });

  it('pauses again, rather than stopping, for a 429 after a card got through', async () => {
    replies(429, card('A'), 429, card('B'));

    expect(await collect(useScryfall().fetchMany(2))).toEqual([
      PAUSED,
      'A',
      PAUSED,
      'B',
    ]);
  });

  it('passes its abort signal to every request', async () => {
    replies(card('A'));
    const abort = new AbortController();

    await collect(useScryfall().fetchMany(1, abort.signal));

    expect(mockedFetch).toHaveBeenCalledWith(expect.anything(), {
      signal: abort.signal,
    });
  });

  // #162, #289: a New game during the cooldown left it waiting 30s.
  it('ends quietly once aborted, sending nothing more', async () => {
    const abort = new AbortController();
    mockedFetch
      .mockResolvedValueOnce(new Response(JSON.stringify(card('A'))))
      .mockImplementationOnce(() => {
        abort.abort();
        return Promise.reject(abort.signal.reason);
      });

    expect(await collect(useScryfall().fetchMany(3, abort.signal))).toEqual([
      'A',
    ]);
    expect(mockedFetch).toHaveBeenCalledTimes(2);
  });
});

describe('useScryfall().fetch', () => {
  beforeEach(() => mockedFetch.mockReset());

  it('gives the card, or the error as a message', async () => {
    replies(card('A'), 404);
    const scryfall = useScryfall();

    expect(await scryfall.fetch()).toMatchObject({ data: { name: 'A' } });
    expect(await scryfall.fetch()).toBe('Scryfall responded with HTTP 404');
  });
});
