import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import AppFormField from '~/components/shared/AppFormField.vue';
import AppSwitch from '~/components/shared/AppSwitch.vue';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const switchEl = () =>
  document.querySelector<HTMLInputElement>('[role="switch"]')!;

describe('AppFormField and AppSwitch (#309)', () => {
  afterEach(unmountAll);

  it('names and describes the control inside it', async () => {
    mountInApp(AppFormField, {
      props: { label: 'Card outline', description: 'Shows an outline' },
      slots: { default: () => h(AppSwitch, { modelValue: false }) },
    });
    await flushPromises();
    const label = document.querySelector('label')!;
    expect(label.textContent).toBe('Card outline');
    expect(label.htmlFor).toBe(switchEl().id);
    const describedBy = switchEl().getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)!.textContent).toBe(
      'Shows an outline',
    );
  });

  it("doesn't point its label at a control that isn't there", async () => {
    mountInApp(AppFormField, {
      props: { label: 'Colors' },
      slots: { default: () => h('div', 'A picker') },
    });
    await flushPromises();
    expect(document.querySelector('label')).toBeNull();
    expect(document.body.textContent).toContain('Colors');
  });

  it('is a checkbox with the switch role, bound to its model', async () => {
    const wrapper = mountInApp(AppSwitch, {
      props: {
        modelValue: false,
        'onUpdate:modelValue': (value: boolean) =>
          wrapper.setProps({ modelValue: value }),
      },
    });
    expect(switchEl().type).toBe('checkbox');
    expect(switchEl().checked).toBe(false);
    switchEl().click();
    await flushPromises();
    expect(wrapper.emitted('update:modelValue')).toEqual([[true]]);
    expect(switchEl().checked).toBe(true);
  });

  it('can be turned off', () => {
    mountInApp(AppSwitch, { props: { modelValue: true, disabled: true } });
    expect(switchEl().disabled).toBe(true);
  });
});
