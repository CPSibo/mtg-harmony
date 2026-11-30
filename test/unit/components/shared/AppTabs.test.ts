import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import AppTabs from '~/components/shared/AppTabs.vue';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const tabs = () => [
  ...document.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
];
const panel = () =>
  document.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');

function press(key: string) {
  document.activeElement!.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
}

async function mountTabs() {
  const wrapper = mountInApp(AppTabs, {
    props: {
      items: [
        { label: 'General', icon: 'i-lucide-settings', slot: 'general' },
        { label: 'Field', slot: 'field' },
        { label: 'Style', slot: 'style' },
      ],
    },
    slots: {
      general: () => h('p', 'General panel'),
      field: () => h('p', 'Field panel'),
      style: () => h('p', 'Style panel'),
    },
  });
  await flushPromises();
  return wrapper;
}

describe('AppTabs (#309)', () => {
  afterEach(unmountAll);

  it('shows the first tab, wired to its panel', async () => {
    await mountTabs();
    expect(document.querySelector('[role="tablist"]')).not.toBeNull();
    const [general, field] = tabs();
    expect(general!.getAttribute('aria-selected')).toBe('true');
    expect(field!.getAttribute('aria-selected')).toBe('false');
    expect(panel()!.textContent).toBe('General panel');
    expect(panel()!.getAttribute('aria-labelledby')).toBe(general!.id);
    expect(general!.getAttribute('aria-controls')).toBe(panel()!.id);
    // Only the open panel is rendered.
    expect(document.querySelectorAll('[role="tabpanel"]')).toHaveLength(1);
  });

  it('opens a tab on click', async () => {
    await mountTabs();
    tabs()[2]!.click();
    await flushPromises();
    expect(tabs()[2]!.getAttribute('aria-selected')).toBe('true');
    expect(panel()!.textContent).toBe('Style panel');
  });

  it('keeps one tab in the tab order: the selected one', async () => {
    await mountTabs();
    expect(tabs().map((t) => t.tabIndex)).toEqual([0, -1, -1]);
    tabs()[1]!.click();
    await flushPromises();
    expect(tabs().map((t) => t.tabIndex)).toEqual([-1, 0, -1]);
  });

  it('moves and opens with the arrow keys, Home and End, wrapping', async () => {
    await mountTabs();
    tabs()[0]!.focus();

    press('ArrowRight');
    await flushPromises();
    expect(document.activeElement).toBe(tabs()[1]);
    expect(panel()!.textContent).toBe('Field panel');

    press('End');
    await flushPromises();
    expect(document.activeElement).toBe(tabs()[2]);

    press('ArrowRight');
    await flushPromises();
    expect(document.activeElement).toBe(tabs()[0]);

    press('ArrowLeft');
    await flushPromises();
    expect(document.activeElement).toBe(tabs()[2]);

    press('Home');
    await flushPromises();
    expect(document.activeElement).toBe(tabs()[0]);
    expect(panel()!.textContent).toBe('General panel');
  });
});
