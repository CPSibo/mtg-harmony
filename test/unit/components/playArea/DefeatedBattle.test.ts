import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DefeatedBattle from '~/components/playArea/DefeatedBattle.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { makeScryfallCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';
import type { ScryfallCard } from '~/types/Scryfall';

type Toast = {
  title?: string;
  description?: string;
  actions?: { label: string; onClick: () => void }[];
};
const toasts: Toast[] = [];
vi.mock('@nuxt/ui/composables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nuxt/ui/composables')>()),
  useToast: () => ({ add: (toast: Toast) => toasts.push(toast) }),
}));

const siege = () =>
  makeScryfallCard({
    name: 'Invasion of Zendikar // Awakened Skyclave',
    layout: 'transform',
    image_uris: undefined,
    card_faces: [
      {
        name: 'Invasion of Zendikar',
        type_line: 'Battle — Siege',
        defense: '1',
        image_uris: { border_crop: 'front.jpg' },
      },
      {
        name: 'Awakened Skyclave',
        type_line: 'Creature — Elemental',
        image_uris: { border_crop: 'back.jpg' },
      },
    ],
  } as Partial<ScryfallCard>);

/** Defeats a Siege cast or added to the board, with the toast watching. */
async function defeat(how: 'cast' | 'added') {
  const board = useBattlefieldStore();
  mountInApp(DefeatedBattle);
  board.castCard(siege(), how);
  const card = board.stacks[0]!.primary;
  board.changeModifier([card], 'defense', -1);
  await flushPromises();
  return { board, card, toast: toasts.at(-1)! };
}

describe('DefeatedBattle (#272)', () => {
  beforeEach(() => (toasts.length = 0));
  afterEach(unmountAll);

  it('offers to flip a mirrored Siege, to cast it transformed', async () => {
    const { board, card, toast } = await defeat('added');

    expect(toast.title).toMatch(/defeated/);
    toast.actions!.find((a) => a.label === 'Flip over')!.onClick();

    expect(card.flipped).toBe(true);
    expect(board.defeatedBattle).toBeNull();
  });

  it('offers to remove a token, which stops existing in exile', async () => {
    const { board, toast } = await defeat('cast');

    expect(toast.description).toMatch(/stops existing/);
    toast.actions!.find((a) => a.label === 'Remove')!.onClick();

    expect(board.stacks).toHaveLength(0);
  });
});
