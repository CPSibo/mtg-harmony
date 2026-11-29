import { flushPromises } from '@vue/test-utils';
import UButton from '@nuxt/ui/components/Button.vue';
import UModal from '@nuxt/ui/components/Modal.vue';
import UIcon from '@nuxt/ui/runtime/vue/components/Icon.vue';
import { afterEach, describe, expect, it } from 'vitest';
import BoardCardStackActions from '~/components/playArea/BoardCardStackActions.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const buttonLabeled = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

function mountActions() {
  const board = useBattlefieldStore();
  const stack = putOnBoard(board, makeCard({ name: 'Grizzly Bears' }));
  const wrapper = mountInApp(BoardCardStackActions, { props: { stack } });
  return { board, stack, wrapper };
}

// #290: every stack mounts these, so they stay cheap.
describe('a stack’s action buttons', () => {
  afterEach(unmountAll);

  it('mounts no confirm dialog of its own', () => {
    const { wrapper } = mountActions();
    expect(wrapper.findAllComponents(UModal)).toHaveLength(0);
  });

  it('uses plain buttons, not Nuxt UI’s', () => {
    const { wrapper } = mountActions();
    expect(wrapper.findAllComponents(UButton)).toHaveLength(0);
    expect(wrapper.findAllComponents(UIcon)).toHaveLength(0);
    expect(wrapper.findAll('button')).toHaveLength(4);
  });

  it('asks the board to remove the card, without removing it', async () => {
    const { stack, wrapper } = mountActions();

    buttonLabeled('Remove card').click();
    await flushPromises();

    expect(wrapper.emitted('removeCard')).toEqual([[stack.primary]]);
    expect(useBattlefieldStore().stacks).toHaveLength(1);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it('taps and untaps the card, naming what it will do', async () => {
    const { stack } = mountActions();

    buttonLabeled('Tap').click();
    await flushPromises();
    expect(stack.primary.tapped).toBe(true);

    buttonLabeled('Untap').click();
    await flushPromises();
    expect(stack.primary.tapped).toBe(false);
  });

  it('asks for the card’s details', () => {
    const { stack, wrapper } = mountActions();
    buttonLabeled('Card details').click();
    expect(wrapper.emitted('showCardDetails')).toEqual([[stack.primary]]);
  });

  it('opens the copy menu', async () => {
    mountActions();
    const copy = buttonLabeled('Copy');
    expect(copy.getAttribute('aria-haspopup')).toBe('menu');

    copy.click();
    await flushPromises();

    expect(copy.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.textContent).toContain('Copy card + counters');
  });

  it('disables every button while a card is being attached', async () => {
    const { board } = mountActions();
    board.startAttaching(
      putOnBoard(board, makeCard({ name: 'Llanowar Elves' })).primary,
    );
    await flushPromises();

    for (const label of ['Tap', 'Card details', 'Copy', 'Remove card'])
      expect(buttonLabeled(label).disabled).toBe(true);
  });
});
