import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import ModifiersMenu from '~/components/playArea/ModifiersMenu.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

describe('ModifiersMenu: P/T counters (#263)', () => {
  afterEach(unmountAll);

  async function setup(ptCounters = 0) {
    const battlefield = useBattlefieldStore();
    const card = putOnBoard(battlefield, makeCard()).primary;
    if (ptCounters) battlefield.setModifierCount(card, 'plus-one', ptCounters);
    mountInApp(ModifiersMenu, { props: { open: true, card } });
    await nextTick();
    const row = document.querySelector<HTMLElement>('.pt-counters')!;
    return { card, row };
  }

  /** Steps the row's number with an arrow key, as the spinner's keys do. */
  const step = (row: HTMLElement, key: 'ArrowUp' | 'ArrowDown') =>
    row
      .querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

  it('has its own row, with -1/-1 on the left and +1/+1 on the right', async () => {
    const { row } = await setup();
    expect(row).not.toBeNull();
    const text = row.textContent!;
    expect(text.indexOf('-1/-1')).toBeLessThan(text.indexOf('+1/+1'));
    expect(document.body.textContent).toContain('cancel each other out');
    // Not a tile in the grid as well.
    const tiles = [...document.querySelectorAll('.modifier-card')];
    expect(tiles.some((t) => t.textContent?.includes('+1/+1'))).toBe(false);
  });

  it('steps through zero from +1/+1 to -1/-1 counters', async () => {
    const { card, row } = await setup(1);

    step(row, 'ArrowDown');
    await nextTick();
    expect(card.modifiers.has('plus-one')).toBe(false);

    step(row, 'ArrowDown');
    await nextTick();
    expect(card.modifiers.get('plus-one')).toBe(-1);

    step(row, 'ArrowUp');
    await nextTick();
    step(row, 'ArrowUp');
    await nextTick();
    expect(card.modifiers.get('plus-one')).toBe(1);
  });

  it('shows the offset with its sign', async () => {
    const { row } = await setup(-2);
    expect(row.querySelector('input')!.value).toBe('-2');
  });
});
