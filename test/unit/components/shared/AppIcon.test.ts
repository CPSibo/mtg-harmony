import UButton from '@nuxt/ui/components/Button.vue';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'vue';
import AppIcon from '~/components/shared/AppIcon';
import { mountInApp, unmountAll } from '../../fixtures/mount';

// #304: an icon is a span with its CSS class, not an Iconify component.
describe('AppIcon', () => {
  afterEach(unmountAll);

  it('renders a hidden span with the icon class', () => {
    const wrapper = mountInApp(AppIcon, {
      props: { name: 'i-lucide-copy' },
      attrs: { class: 'size-5' },
    });

    const el = wrapper.element as HTMLElement;
    expect(el.tagName).toBe('SPAN');
    expect([...el.classList]).toEqual(['i-lucide-copy', 'size-5']);
    expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('renders a component given in place of a name', () => {
    const wrapper = mountInApp(AppIcon, {
      props: { name: { render: () => h('b', 'custom') } },
    });

    expect(wrapper.html()).toBe('<b>custom</b>');
  });

  it("stands in for Nuxt UI's own icons", () => {
    mountInApp(UButton, { props: { icon: 'i-lucide-copy', label: 'Copy' } });

    const button = document.querySelector('button')!;
    expect(button.querySelector('svg')).toBeNull();
    expect(button.querySelector('span.i-lucide-copy')).not.toBeNull();
  });
});
