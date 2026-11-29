import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import RemoveCardsModal from '~/components/playArea/RemoveCardsModal.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

function boardCard(name: string) {
  return putOnBoard(useBattlefieldStore(), makeCard({ name })).primary;
}

// The one remove confirm (#290): a stack's button, its details and the
// selection all open it.
describe('the remove confirm', () => {
  afterEach(unmountAll);

  it('names a single card', async () => {
    const card = boardCard('Grizzly Bears');
    mountInApp(RemoveCardsModal, { props: { open: true, cards: [card] } });
    await flushPromises();

    expect(document.body.textContent).toContain(
      'Do you want to remove Grizzly Bears from the battlefield?',
    );
    expect(buttonNamed('Remove Grizzly Bears')).toBeDefined();
  });

  it('counts several cards', async () => {
    const cards = [boardCard('Grizzly Bears'), boardCard('Llanowar Elves')];
    mountInApp(RemoveCardsModal, { props: { open: true, cards } });
    await flushPromises();

    expect(buttonNamed('Remove 2 cards')).toBeDefined();
  });

  it('says what a single card frees', async () => {
    const board = useBattlefieldStore();
    const card = boardCard('Grizzly Bears');
    card.stack!.attachments.add(makeCard({ name: 'Rancor' }));
    mountInApp(RemoveCardsModal, { props: { open: true, cards: [card] } });
    await flushPromises();

    expect(document.body.textContent).toContain(
      'Cards attached to it or under it stay on the board, detached.',
    );
    expect(board.stacks).toHaveLength(1);
  });

  it('tells its opener when it was canceled', async () => {
    const card = boardCard('Grizzly Bears');
    const wrapper = mountInApp(RemoveCardsModal, {
      props: { open: true, cards: [card] },
    });
    await flushPromises();

    buttonNamed('Cancel').click();
    await flushPromises();

    expect(wrapper.emitted('canceled')).toHaveLength(1);
    expect(wrapper.emitted('removed')).toBeUndefined();
    expect(useBattlefieldStore().stacks).toHaveLength(1);
  });
});
