import { flushPromises } from '@vue/test-utils';
import AppDialog from '~/components/shared/AppDialog.vue';
import AppMenu from '~/components/shared/AppMenu.vue';
import { afterEach, describe, expect, it } from 'vitest';
import BoardCardStackActions from '~/components/playArea/BoardCardStackActions.vue';
import { forcedHover } from '~/components/playArea/forcedHover';
import { useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { afterMount, mountInApp, unmountAll } from '../../fixtures/mount';

const buttonLabeled = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

async function mountActions() {
  const board = useBattlefieldStore();
  const stack = putOnBoard(board, makeCard({ name: 'Grizzly Bears' }));
  const wrapper = mountInApp(BoardCardStackActions, { props: { stack } });
  await afterMount();
  return { board, stack, wrapper };
}

// #290: every stack mounts these, so they stay cheap.
describe('a stack’s action buttons', () => {
  afterEach(unmountAll);

  it('mounts no confirm dialog of its own', async () => {
    const { wrapper } = await mountActions();
    expect(wrapper.findAllComponents(AppDialog)).toHaveLength(0);
  });

  // #302: the board holds the one copy menu.
  it('mounts no menu of its own', async () => {
    const { wrapper } = await mountActions();
    expect(wrapper.findAllComponents(AppMenu)).toHaveLength(0);
    expect(document.querySelector('[role=menu]')).toBeNull();
  });

  it('uses plain buttons', async () => {
    const { wrapper } = await mountActions();
    expect(wrapper.findAll('button')).toHaveLength(4);
  });

  it('asks the board to remove the card, without removing it', async () => {
    const { stack, wrapper } = await mountActions();

    buttonLabeled('Remove card').click();
    await flushPromises();

    expect(wrapper.emitted('removeCard')).toEqual([[stack.primary]]);
    expect(useBattlefieldStore().stacks).toHaveLength(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('taps and untaps the card, naming what it will do', async () => {
    const { stack } = await mountActions();

    buttonLabeled('Tap').click();
    await flushPromises();
    expect(stack.primary.tapped).toBe(true);

    buttonLabeled('Untap').click();
    await flushPromises();
    expect(stack.primary.tapped).toBe(false);
  });

  it('asks for the card’s details', async () => {
    const { stack, wrapper } = await mountActions();
    buttonLabeled('Card details').click();
    expect(wrapper.emitted('showCardDetails')).toEqual([[stack.primary]]);
  });

  it('asks the board for the copy menu, at its Copy button', async () => {
    const { stack, wrapper } = await mountActions();
    const copy = buttonLabeled('Copy');
    expect(copy.getAttribute('aria-haspopup')).toBe('menu');

    copy.click();
    await flushPromises();

    expect(wrapper.emitted('copy')).toEqual([[stack.primary, copy]]);
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('disables every button while a card is being attached', async () => {
    const { board } = await mountActions();
    board.startAttaching(
      putOnBoard(board, makeCard({ name: 'Llanowar Elves' })).primary,
    );
    await flushPromises();

    for (const label of ['Tap', 'Card details', 'Copy', 'Remove card'])
      expect(buttonLabeled(label).disabled).toBe(true);
  });
});

describe('forced hover for the tour (#110)', () => {
  afterEach(() => {
    unmountAll();
    forcedHover.value = null;
  });

  it('shows the buttons while the tour points at the card', async () => {
    const { stack } = await mountActions();
    const actions = document.querySelector('.stack-actions')!;
    expect(actions.hasAttribute('data-forced-hover')).toBe(false);

    forcedHover.value = stack.primary.id;
    await flushPromises();
    expect(actions.hasAttribute('data-forced-hover')).toBe(true);
  });

  it('leaves them hidden while attaching, when the card is the target', async () => {
    const { stack, board } = await mountActions();
    board.startAttaching(
      putOnBoard(board, makeCard({ name: 'Llanowar Elves' })).primary,
    );
    forcedHover.value = stack.primary.id;
    await flushPromises();

    const actions = document.querySelector('.stack-actions')!;
    expect(actions.hasAttribute('data-forced-hover')).toBe(false);
  });
});
