import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import AppInputNumber from '~/components/shared/AppInputNumber.vue';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const input = () => document.querySelector<HTMLInputElement>('input')!;
const stepper = (name: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

function mountField(props: Record<string, unknown>) {
  const wrapper: VueWrapper = mountInApp(AppInputNumber, {
    props: {
      'onUpdate:modelValue': (value: number): void =>
        void wrapper.setProps({ modelValue: value }),
      modelValue: 0,
      ...props,
    },
  });
  return wrapper;
}

/** Types `text` and commits it, as a blur or Enter does. */
async function type(text: string) {
  input().value = text;
  input().dispatchEvent(new Event('input', { bubbles: true }));
  input().dispatchEvent(new Event('change', { bubbles: true }));
  await flushPromises();
}

describe('AppInputNumber (#309)', () => {
  afterEach(unmountAll);

  it('is a number field showing the value', () => {
    mountField({ modelValue: 3, min: 0, max: 10 });
    expect(input().type).toBe('number');
    expect(input().value).toBe('3');
    expect(input().min).toBe('0');
    expect(input().max).toBe('10');
  });

  it('steps up and down with its buttons', async () => {
    const wrapper = mountField({ modelValue: 3 });
    stepper('Increment').click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toEqual([[4]]);
    stepper('Decrement').click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toEqual([[4], [3]]);
    expect(input().value).toBe('3');
  });

  it('turns a stepper off at its bound', async () => {
    const wrapper = mountField({ modelValue: 9, min: 0, max: 10 });
    expect(stepper('Increment').disabled).toBe(false);
    stepper('Increment').click();
    await flushPromises();
    expect(stepper('Increment').disabled).toBe(true);
    await wrapper.setProps({ modelValue: 0 });
    expect(stepper('Decrement').disabled).toBe(true);
  });

  it('commits a typed value, clamped to the bounds', async () => {
    const wrapper = mountField({ modelValue: 3, min: 1, max: 10 });
    await type('7');
    await type('42');
    await type('-5');
    expect(wrapper.emitted('update:modelValue')).toEqual([[7], [10], [1]]);
    expect(input().value).toBe('1');
  });

  it('takes negative values with no minimum', async () => {
    const wrapper = mountField({ modelValue: 0 });
    await type('-2');
    stepper('Decrement').click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toEqual([[-2], [-3]]);
  });

  it('commits an emptied field as 0, within the bounds', async () => {
    const wrapper = mountField({ modelValue: 5, min: 2 });
    await type('');
    expect(wrapper.emitted('update:modelValue')).toEqual([[2]]);
    expect(input().value).toBe('2');
  });

  it('shows the value again when a commit leaves it unchanged', async () => {
    const wrapper = mountField({ modelValue: 10, max: 10 });
    await type('99');
    expect(wrapper.emitted('update:modelValue')).toBeUndefined();
    expect(input().value).toBe('10');
  });

  it('steps and commits at once with the arrow keys, within the bounds', async () => {
    const wrapper = mountField({ modelValue: 1, min: 0 });
    const press = async (key: string) => {
      input().dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      );
      await flushPromises();
    };
    await press('ArrowUp');
    await press('ArrowDown');
    await press('ArrowDown');
    await press('ArrowDown');
    expect(wrapper.emitted('update:modelValue')).toEqual([[2], [1], [0]]);
  });

  it('steps from what was typed, not yet committed', async () => {
    const wrapper = mountField({ modelValue: 1 });
    input().value = '7';
    input().dispatchEvent(new Event('input', { bubbles: true }));
    stepper('Increment').click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toEqual([[8]]);
  });

  it('puts its attributes on the input, its class on the root', () => {
    mountField({ modelValue: 1, 'aria-label': 'Counters', class: 'w-28' });
    expect(input().getAttribute('aria-label')).toBe('Counters');
    expect(input().parentElement!.classList).toContain('w-28');
  });
});
