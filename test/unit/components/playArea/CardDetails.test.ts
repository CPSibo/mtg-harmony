import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CardDetails from '~/components/playArea/CardDetails.vue';
import { EDIT_CUSTOM_PT } from '~/components/playArea/customPtEditor';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import {
  makeMeldCards,
  makeScryfallCard,
  makeTokenMaker,
} from '../../fixtures/cards';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

const fetchCardById = vi.fn();
vi.mock('~/composables/useScryfall', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/composables/useScryfall')>()),
  fetchCardById: (id: string) => fetchCardById(id),
}));

/** A Room with its first door unlocked and its second locked. */
function boardRoom() {
  const card = createBoardCard(
    makeScryfallCard({
      name: 'Bottomless Pool // Locker Room',
      layout: 'split',
      type_line: 'Enchantment — Room // Enchantment — Room',
      card_faces: [
        { name: 'Bottomless Pool', type_line: 'Enchantment — Room' },
        { name: 'Locker Room', type_line: 'Enchantment — Room' },
      ],
    }),
  );
  card.lockedDoors = [1];
  const board = useBattlefieldStore();
  return putOnBoard(board, card).primary;
}

describe('CardDetails', () => {
  afterEach(unmountAll);

  it.each([
    ['Lock Bottomless Pool', [0, 1]],
    ['Unlock Locker Room', []],
  ])('closes after "%s" (#205)', async (name, lockedDoors) => {
    const card = boardRoom();
    const wrapper = mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();

    buttonNamed(name).click();
    await flushPromises();

    expect(card.lockedDoors).toEqual(lockedDoors);
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
  });
});

describe('CardDetails: Custom P/T', () => {
  afterEach(unmountAll);

  it('turning it on closes details and opens the P/T window', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(makeScryfallCard({ power: '2', toughness: '2' })),
    ).primary;
    const editPt = vi.fn();
    const wrapper = mountInApp(CardDetails, {
      props: { card, open: true },
      global: { provide: { [EDIT_CUSTOM_PT]: editPt } },
    });
    await flushPromises();

    buttonNamed('Custom P/T').click();
    await flushPromises();

    expect(card.customPt).toEqual({ power: 2, toughness: 2 });
    expect(editPt).toHaveBeenCalledWith(card);
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
  });

  it('turning it off keeps details open', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(makeScryfallCard()),
    ).primary;
    card.customPt = { power: 1, toughness: 1 };
    const editPt = vi.fn();
    const wrapper = mountInApp(CardDetails, {
      props: { card, open: true },
      global: { provide: { [EDIT_CUSTOM_PT]: editPt } },
    });
    await flushPromises();

    buttonNamed('Turn off P/T').click();
    await flushPromises();

    expect(card.customPt).toBeUndefined();
    expect(editPt).not.toHaveBeenCalled();
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });
});

describe('CardDetails: Create token (#203)', () => {
  const OOZE = {
    id: 'ooze-id',
    name: 'Ooze',
    type_line: 'Token Creature — Ooze',
  };
  const CLUE = {
    id: 'clue-id',
    name: 'Clue',
    type_line: 'Token Artifact — Clue',
  };

  beforeEach(() => {
    fetchCardById.mockReset();
    fetchCardById.mockImplementation(async (id: string) =>
      makeScryfallCard({ id, name: id === 'ooze-id' ? 'Ooze' : 'Clue' }),
    );
  });
  afterEach(unmountAll);

  function boardCard(tokens: (typeof OOZE)[]) {
    const board = useBattlefieldStore();
    const card = createBoardCard(
      makeTokenMaker(tokens, { name: 'Mitotic Slime' }),
    );
    return { board, card: putOnBoard(board, card).primary };
  }

  it('creates the only token at once, and closes', async () => {
    const { board, card } = boardCard([OOZE]);
    const wrapper = mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();

    buttonNamed('Create Ooze').click();
    await flushPromises();

    expect(fetchCardById).toHaveBeenCalledWith('ooze-id');
    expect(board.stacks.map((s) => s.primary.scryfallInfo.name)).toEqual([
      'Mitotic Slime',
      'Ooze',
    ]);
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
  });

  it('opens a picker for a card with several tokens', async () => {
    const { card } = boardCard([OOZE, CLUE]);
    const wrapper = mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();

    buttonNamed('Create token…').click();
    await flushPromises();

    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);
    // The picker loads on first use.
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain('Token Artifact — Clue'),
    );
  });

  it('has no Create button for a card that makes no tokens', async () => {
    const card = putOnBoard(
      useBattlefieldStore(),
      createBoardCard(makeScryfallCard()),
    ).primary;
    mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();

    expect(document.body.textContent).not.toContain('Create');
  });
});

describe('CardDetails: tokens and physical cards (#269)', () => {
  afterEach(unmountAll);

  async function details(how: 'cast' | 'added') {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard(), how);
    // The store's reactive card, as the board passes it.
    const card = board.stacks.at(-1)!.primary;
    mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();
    return card;
  }

  it('marks a card added by hand as a token, and back', async () => {
    const card = await details('added');
    const button = buttonNamed('Token');
    expect(button.getAttribute('aria-pressed')).toBe('false');

    button.click();
    await flushPromises();
    expect(card.physical).toBeFalsy();
    expect(buttonNamed('Token').getAttribute('aria-pressed')).toBe('true');

    buttonNamed('Token').click();
    await flushPromises();
    expect(card.physical).toBe(true);
  });

  it('keeps a cast card a token, and says why', async () => {
    await details('cast');
    const button = buttonNamed('Token');

    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.disabled).toBe(true);
    expect(button.title).toMatch(/always a token/);
  });

  it('disables Meld for token halves, and says why', async () => {
    const board = useBattlefieldStore();
    const { bruna, gisela } = makeMeldCards();
    const card = board.castCard(bruna).primary;
    board.castCard(gisela);
    mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();

    const meld = buttonNamed('Meld');
    expect(meld.disabled).toBe(true);
    expect(meld.title).toBe("Tokens can't meld");
  });
});

describe('CardDetails: adventures (#270)', () => {
  afterEach(unmountAll);

  async function giantDetails() {
    const board = useBattlefieldStore();
    board.castCard(
      makeScryfallCard({ name: 'Bonecrusher Giant', layout: 'adventure' }),
      'added',
    );
    const card = board.stacks.at(-1)!.primary;
    mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();
    return card;
  }

  it('sends an adventure card on its adventure', async () => {
    const card = await giantDetails();

    buttonNamed('Go on an adventure').click();
    await flushPromises();

    expect(card.presence).toBe('adventure');
  });

  it('casts a card on its adventure as its creature', async () => {
    const card = await giantDetails();
    useBattlefieldStore().sendOnAdventure(card);
    await flushPromises();

    buttonNamed('Cast creature').click();
    await flushPromises();

    expect(card.presence).toBeUndefined();
  });

  it('disables battlefield actions on an adventure, and says why', async () => {
    const card = await giantDetails();
    useBattlefieldStore().sendOnAdventure(card);
    await flushPromises();

    for (const name of [
      'Tap',
      'Counters',
      'Custom P/T',
      'Attach to...',
      'Put under...',
    ]) {
      const button = buttonNamed(name);
      expect(button.disabled, name).toBe(true);
      expect(button.title, name).toMatch(/On an adventure/);
    }
  });

  it('offers no adventure to other cards', async () => {
    const board = useBattlefieldStore();
    board.castCard(makeScryfallCard(), 'added');
    mountInApp(CardDetails, {
      props: { card: board.stacks.at(-1)!.primary, open: true },
    });
    await flushPromises();

    expect(() => buttonNamed('Go on an adventure')).toThrow();
  });
});

// #342: details showed the front's text for a card on its back.
describe('CardDetails: a card on its back', () => {
  afterEach(unmountAll);

  async function openDetails(
    info: Parameters<typeof makeScryfallCard>[0],
    shownAs: 'art' | 'text',
  ) {
    const card = createBoardCard(makeScryfallCard(info));
    card.flipped = true;
    card.shownAs = shownAs;
    putOnBoard(useBattlefieldStore(), card);
    mountInApp(CardDetails, { props: { card, open: true } });
    await flushPromises();
    return document.body.textContent;
  }

  it('shows no text beside a face-down card', async () => {
    const text = await openDetails(
      { type_line: 'Creature — Secret', oracle_text: 'Hidden words.' },
      'art',
    );
    expect(text).not.toContain('Hidden words.');
    expect(text).not.toContain('Creature — Secret');
  });

  it("shows a double-faced card's back as text", async () => {
    const image_uris = { border_crop: 'https://img.example/face.jpg' };
    const text = await openDetails(
      {
        layout: 'transform',
        image_uris: undefined,
        card_faces: [
          { name: 'Day', oracle_text: 'Front words.', image_uris },
          { name: 'Night', oracle_text: 'Back words.', image_uris },
        ],
      },
      'text',
    );
    expect(text).toContain('Back words.');
    expect(text).not.toContain('Front words.');
  });
});
