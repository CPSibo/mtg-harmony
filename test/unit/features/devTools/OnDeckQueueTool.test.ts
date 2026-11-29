import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScryfallCard } from '~/types/Scryfall';
import { createBoardCard } from '~/features/battlefield';
import { useDiscordFetcherStore } from '~/features/discordFetcher';
import OnDeckQueueTool from '~/features/devTools/components/OnDeckQueueTool.vue';
import { makeScryfallCard } from '../../fixtures/cards';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

vi.mock('~/composables/useScryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/useScryfall')>()),
  useScryfall: () => ({
    fetch: vi.fn(),
    // On-deck's own top-up, should the queue run low.
    fetchMany: async function* () {
      yield { data: makeScryfallCard({ name: 'Random' }), date: new Date() };
    },
  }),
}));

let lookup: (kind: string, text: string) => Promise<ScryfallCard>;
vi.mock('~/features/devTools/scryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/features/devTools/scryfall')>()),
  fetchDevCard: (kind: string, text: string) => lookup(kind, text),
}));

const names = () =>
  useDiscordFetcherStore().queue.map((c) => c.scryfallInfo.name);

function queue(...cardNames: string[]) {
  useDiscordFetcherStore().setQueue(
    cardNames.map((name) => createBoardCard(makeScryfallCard({ name }))),
  );
}

function buttonLabeled(label: string) {
  const button = document.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  if (!button) throw new Error(`No button labeled "${label}"`);
  return button;
}

describe('OnDeckQueueTool (#268)', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'Image',
      class {
        src = '';
      },
    );
    lookup = async (_kind, text) => makeScryfallCard({ name: text });
  });
  afterEach(unmountAll);

  it('lists the queue, next first', () => {
    queue('Alpha', 'Beta');
    mountInApp(OnDeckQueueTool);
    expect(document.body.textContent).toMatch(/Alpha.*Beta/);
  });

  it('puts a quick pick at the front of the queue', async () => {
    queue('Alpha');
    let asked = '';
    lookup = async (kind, text) => {
      asked = `${kind}:${text}`;
      return makeScryfallCard({ name: 'Bruna, the Fading Light' });
    };
    mountInApp(OnDeckQueueTool);

    buttonNamed('Meld').click();
    await flushPromises();

    expect(asked).toContain('query:layout:meld');
    expect(names()).toEqual(['Bruna, the Fading Light', 'Alpha']);
  });

  it('queues a card by exact name', async () => {
    let asked = '';
    lookup = async (kind, text) => {
      asked = `${kind}:${text}`;
      return makeScryfallCard({ name: text });
    };
    const wrapper = mountInApp(OnDeckQueueTool);

    await wrapper.find('input').setValue('Fire // Ice');
    buttonNamed('Exact name').click();
    await flushPromises();

    expect(asked).toBe('name:Fire // Ice');
    expect(names()[0]).toBe('Fire // Ice');
  });

  it('shows the picked card straight away when asked to', async () => {
    mountInApp(OnDeckQueueTool);
    document.querySelector<HTMLButtonElement>('button[role="switch"]')!.click();
    await flushPromises();

    buttonNamed('Saga').click();
    await flushPromises();

    expect(useDiscordFetcherStore().card?.scryfallInfo.name).toContain(
      't:saga',
    );
  });

  it('says why a lookup failed', async () => {
    lookup = async () => {
      throw new Error('No cards found.');
    };
    mountInApp(OnDeckQueueTool);

    buttonNamed('Token').click();
    await flushPromises();

    expect(document.body.textContent).toContain('No cards found.');
  });

  it('moves, removes and clears queued cards', async () => {
    queue('Alpha', 'Beta', 'Gamma');
    mountInApp(OnDeckQueueTool);

    buttonLabeled('Move Gamma up').click();
    await flushPromises();
    expect(names()).toEqual(['Alpha', 'Gamma', 'Beta']);

    buttonLabeled('Remove Alpha').click();
    await flushPromises();
    expect(names()).toEqual(['Gamma', 'Beta']);

    buttonNamed('Clear queue').click();
    await flushPromises();
    expect(names()).toEqual([]);
  });
});
