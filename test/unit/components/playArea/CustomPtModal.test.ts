import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import CustomPtModal from '~/components/playArea/CustomPtModal.vue';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeScryfallCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

async function openFor(power = '2') {
  const board = useBattlefieldStore();
  const card = putOnBoard(
    board,
    createBoardCard(makeScryfallCard({ power, toughness: '3' })),
  ).primary;
  board.toggleCustomPt(card);
  const wrapper = mountInApp(CustomPtModal, { props: { card, open: true } });
  await nextTick();
  await nextTick();
  return Object.assign(card, { wrapper });
}

const button = (label: string) =>
  [...document.body.querySelectorAll('button')].find(
    (b) =>
      b.getAttribute('aria-label') === label || b.textContent?.trim() === label,
  )!;
const field = (part: string) =>
  document.body.querySelector<HTMLInputElement>(`#custom-pt-${part}`)!;

async function typeInto(input: HTMLInputElement, text: string) {
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await nextTick();
}

describe('CustomPtModal', () => {
  afterEach(unmountAll);

  it('labels each row with its initial and its whole word, capitalized in the text', async () => {
    await openFor();

    const label = (part: string) =>
      [
        ...document.body.querySelectorAll(
          `label[for="custom-pt-${part}"] span`,
        ),
      ].map((s) => s.textContent);
    // Not CSS capitalize, which Chrome drops after a resize across md.
    expect(label('power')).toEqual(['P', 'Power']);
    expect(label('toughness')).toEqual(['T', 'Toughness']);
  });

  it('raises and lowers each value, and both', async () => {
    const card = await openFor();

    button('Raise power').click();
    button('Lower toughness').click();
    expect(card.customPt).toEqual({ power: 3, toughness: 2 });

    button('+1/+1').click();
    expect(card.customPt).toEqual({ power: 4, toughness: 3 });
    button('−1/−1').click();
    expect(card.customPt).toEqual({ power: 3, toughness: 2 });
  });

  it('sets a typed number, X or *', async () => {
    const card = await openFor();

    await typeInto(field('power'), '-4');
    await typeInto(field('toughness'), 'X');

    expect(card.customPt).toEqual({ power: -4, toughness: 'X' });
  });

  it('waits for a value before applying what is typed', async () => {
    const card = await openFor();

    await typeInto(field('power'), '-');

    expect(card.customPt).toEqual({ power: 2, toughness: 3 });
    expect(field('power').value).toBe('-');
  });

  it('sets X or * with a button', async () => {
    const card = await openFor();

    button('Set power to X').click();
    button('Set toughness to *').click();

    expect(card.customPt).toEqual({ power: 'X', toughness: '*' });
  });

  it('goes back to the printed number when X or * is pressed again', async () => {
    const card = await openFor();
    button('Set power to X').click();
    button('Set toughness to *').click();

    button('Set power to X').click();
    button('Set toughness to *').click();

    expect(card.customPt).toEqual({ power: 2, toughness: 3 });
  });

  it('goes back to 1 when the printed value is not a number', async () => {
    const card = await openFor('*');

    button('Set power to *').click();

    expect(card.customPt).toEqual({ power: 1, toughness: 3 });
  });

  it('turns custom P/T off once it has closed', async () => {
    const card = await openFor();
    const { wrapper } = card;

    button('Turn off').click();
    await nextTick();
    expect(wrapper.emitted('update:open')?.at(-1)).toEqual([false]);

    await wrapper.setProps({ open: false });
    await vi.waitFor(() => expect(card.customPt).toBeUndefined());
  });

  it("can't step X or *", async () => {
    await openFor('*');

    expect(button('Raise power').disabled).toBe(true);
    expect(button('Raise toughness').disabled).toBe(false);
  });
});
