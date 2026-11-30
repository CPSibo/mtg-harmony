import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import FloatingBar from '~/features/palette/components/FloatingBar.vue';
import { mountInApp, unmountAll } from '../../fixtures/mount';

describe('FloatingBar', () => {
  afterEach(unmountAll);

  // #230: the search box kept focus while the palette animated out, so the
  // next "/" was typed into it instead of opening the palette again.
  it('lets go of focus as soon as it starts closing', async () => {
    const wrapper = mountInApp(FloatingBar, { props: { open: true } });
    const input = await vi.waitFor(() => {
      const el = document.querySelector<HTMLInputElement>(
        '[role=dialog] input',
      );
      if (!el) throw new Error('No search box yet');
      return el;
    });
    input.focus();
    expect(document.activeElement).toBe(input);

    await wrapper.setProps({ open: false });
    await nextTick();

    expect(document.activeElement).not.toBe(input);
  });

  // #307: a command picked after a search closed it with the search still
  // typed, and the next "/" opened it filtered by that.
  it('opens with an empty search, however it closed', async () => {
    const wrapper = mountInApp(FloatingBar, { props: { open: true } });
    const box = () =>
      document.querySelector<HTMLInputElement>('[role=combobox]');
    const input = await vi.waitFor(() => {
      const el = box();
      if (!el) throw new Error('No search box yet');
      return el;
    });
    input.value = 'select all';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();

    // As a picked command closes it: the parent, not the window.
    await wrapper.setProps({ open: false });
    await nextTick();
    await wrapper.setProps({ open: true });
    const reopened = await vi.waitFor(() => {
      const el = box();
      if (!el) throw new Error('No search box yet');
      return el;
    });

    expect(reopened.value).toBe('');
  });
});
