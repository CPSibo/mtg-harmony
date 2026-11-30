import { afterEach, describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import GroupModifiersMenu from '~/components/playArea/GroupModifiersMenu.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { putOnBoard } from '../../fixtures/board';
import { makeCard } from '../../fixtures/cards';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

/** The button in the document labeled `label`. */
function buttonLabeled(label: string) {
  const button = document.querySelector<HTMLButtonElement>(
    `button[aria-label="${label}"]`,
  );
  if (!button) throw new Error(`No button labeled "${label}"`);
  return button;
}

describe('GroupModifiersMenu (#221)', () => {
  afterEach(unmountAll);

  function setup() {
    const battlefield = useBattlefieldStore();
    const a = putOnBoard(battlefield, makeCard()).primary;
    const b = putOnBoard(battlefield, makeCard()).primary;
    battlefield.setModifierCount(a, 'plus-one', 2);
    battlefield.setModifierCount(a, 'loyalty', 2);
    const wrapper = mountInApp(GroupModifiersMenu, {
      props: { open: true, cards: [a, b] },
    });
    return { a, b, wrapper };
  }

  it('changes every card by one, keeping their own counts', async () => {
    const { a, b } = setup();
    await nextTick();

    buttonLabeled('Add Loyalty').click();
    await nextTick();
    expect(a.modifiers.get('loyalty')).toBe(3);
    expect(b.modifiers.get('loyalty')).toBe(1);

    buttonLabeled('Remove Loyalty').click();
    await nextTick();
    expect(a.modifiers.get('loyalty')).toBe(2);
    expect(b.modifiers.has('loyalty')).toBe(false);
  });

  /** Steps the P/T row's number with an arrow key, as its spinner does. */
  function stepPt(key: 'ArrowUp' | 'ArrowDown') {
    document
      .querySelector('.pt-counters input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  it('adds +1/+1 or -1/-1 counters to each card, which cancel out (#263)', async () => {
    const { a, b } = setup();
    await nextTick();
    const input =
      document.querySelector<HTMLInputElement>('.pt-counters input')!;
    expect(input.value).toBe('0');

    stepPt('ArrowDown');
    await nextTick();
    expect(a.modifiers.get('plus-one')).toBe(1);
    expect(b.modifiers.get('plus-one')).toBe(-1);
    expect(input.value).toBe('-1');

    stepPt('ArrowUp');
    await nextTick();
    stepPt('ArrowUp');
    await nextTick();
    expect(a.modifiers.get('plus-one')).toBe(3);
    expect(b.modifiers.get('plus-one')).toBe(1);
    // Shown without a + until #320.
    expect(input.value).toBe('1');
  });

  it('starts the box at zero each time it opens (#263)', async () => {
    const { a, wrapper } = setup();
    await nextTick();
    stepPt('ArrowUp');
    await nextTick();

    await wrapper.setProps({ open: false });
    await wrapper.setProps({ open: true });
    await nextTick();
    const input =
      document.querySelector<HTMLInputElement>('.pt-counters input')!;
    expect(input.value).toBe('0');
    expect(a.modifiers.get('plus-one')).toBe(3);
  });

  it('lists +1/+1 and -1/-1 apart from the other modifiers (#263)', async () => {
    setup();
    await nextTick();
    expect(document.querySelector('[aria-label="Remove +1/+1"]')).toBeNull();
    expect(document.body.textContent).toContain(
      "Added to each card's existing counters",
    );
  });

  it('says how many of the cards have each modifier', async () => {
    setup();
    await nextTick();
    expect(document.body.textContent).toContain('on 1 of 2');
  });

  it('clears every card', async () => {
    const { a } = setup();
    await nextTick();
    buttonNamed('Clear all').click();
    await nextTick();
    expect(a.modifiers.size).toBe(0);
  });
});
