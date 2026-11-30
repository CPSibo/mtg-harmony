import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import StackCopyMenu from '~/components/playArea/StackCopyMenu.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import type { BoardCard } from '~/types/PlayArea';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const toasts: { id?: string; title?: string }[] = [];
vi.mock('@nuxt/ui/composables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@nuxt/ui/composables')>()),
  useToast: () => ({
    add: (toast: (typeof toasts)[number]) => toasts.push(toast),
  }),
}));

type Menu = { open(card: BoardCard, button: HTMLElement): void };

const menuItems = () =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].map(
    (i) => [i.textContent?.trim(), i] as const,
  );

/** A stack's actions and Copy button, as the board renders them. */
function stackButton() {
  const actions = document.createElement('div');
  actions.className = 'stack-actions';
  const button = document.createElement('button');
  button.setAttribute('aria-label', 'Copy');
  actions.append(button);
  document.body.append(actions);
  return button;
}

async function openMenu() {
  const board = useBattlefieldStore();
  const stack = putOnBoard(board, makeCard({ name: 'Grizzly Bears' }));
  const wrapper = mountInApp(StackCopyMenu);
  const button = stackButton();
  button.focus();
  (wrapper.vm as unknown as Menu).open(stack.primary, button);
  await flushPromises();
  return { board, stack, button };
}

// #302: the board's one copy menu, opened by any stack's Copy button.
describe('the stack copy menu', () => {
  beforeEach(() => (toasts.length = 0));
  afterEach(unmountAll);

  it('offers the three copies', async () => {
    await openMenu();
    expect(menuItems().map(([label]) => label)).toEqual([
      'Copy card',
      'Copy card + counters',
      'Copy everything',
    ]);
  });

  it('marks the button that opened it, until it closes', async () => {
    const { button } = await openMenu();
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.parentElement!.hasAttribute('data-menu-open')).toBe(true);

    menuItems()[0]![1].click();
    await flushPromises();

    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.parentElement!.hasAttribute('data-menu-open')).toBe(false);
  });

  it('copies the card it was opened for', async () => {
    const { board, stack } = await openMenu();

    menuItems()[2]![1].click();
    await flushPromises();

    expect(board.stacks).toHaveLength(2);
    expect(board.stacks[1]!.primary.scryfallInfo.name).toBe(
      stack.primary.scryfallInfo.name,
    );
    expect(toasts).toEqual([
      expect.objectContaining({
        id: 'selection.copy',
        title: 'Copied Grizzly Bears',
      }),
    ]);
  });

  it('gives focus back to the button when it closes', async () => {
    const { button } = await openMenu();

    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await flushPromises();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(menuItems()).toHaveLength(0);
    expect(document.activeElement).toBe(button);
  });
});
