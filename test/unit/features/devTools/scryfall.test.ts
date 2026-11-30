import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDevCard, QUICK_PICKS } from '~/features/devTools/scryfall';
import { makeScryfallCard } from '../../fixtures/cards';

describe('dev tools Scryfall lookups (#268)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fetches a random card matching a query', async () => {
    const card = makeScryfallCard({ name: 'Delver of Secrets' });
    const fetch = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(card)),
    );
    vi.stubGlobal('fetch', fetch);

    await expect(fetchDevCard('query', ' layout:transform ')).resolves.toEqual(
      card,
    );
    const url = new URL(fetch.mock.calls[0]![0]);
    expect(url.pathname).toBe('/cards/random');
    expect(url.searchParams.get('q')).toBe('layout:transform');
  });

  it('fetches a card by its exact name', async () => {
    const fetch = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(makeScryfallCard())),
    );
    vi.stubGlobal('fetch', fetch);

    await fetchDevCard('name', 'Fire // Ice');
    const url = new URL(fetch.mock.calls[0]![0]);
    expect(url.pathname).toBe('/cards/named');
    expect(url.searchParams.get('exact')).toBe('Fire // Ice');
  });

  it("throws Scryfall's own explanation of an error", async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ object: 'error', details: 'No cards found.' }),
            { status: 404 },
          ),
      ),
    );

    await expect(fetchDevCard('query', 'xyzzy')).rejects.toThrow(
      'No cards found.',
    );
  });

  it('offers one quick pick per layout or type asked for', () => {
    expect(QUICK_PICKS.map((p) => p.label)).toEqual([
      'MDFC',
      'Transform',
      'Split',
      'Flip',
      'Adventure',
      'Meld',
      'Creature',
      'Land',
      'Prepared',
      'Saga',
      'Battle',
      'Token',
    ]);
  });
});
