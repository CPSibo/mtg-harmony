import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, h, inject, nextTick, type Ref } from 'vue';
import { portalTargetInjectionKey } from '@nuxt/ui/composables';
import AppDialog from '~/components/shared/AppDialog.vue';
import { topModalLayer } from '~/components/shared/dialogLayers';
import { mountInApp, unmountAll } from '../../fixtures/mount';

type Props = InstanceType<typeof AppDialog>['$props'];

function mountDialog(props: Props = {}, slots: Record<string, unknown> = {}) {
  return mountInApp(AppDialog, {
    props: { title: 'Hello', description: 'A test dialog', ...props },
    slots: {
      ...(slots.content
        ? {}
        : { body: () => h('button', { id: 'inside' }, 'Inside') }),
      ...slots,
    },
  });
}

const dialog = () => document.querySelector('dialog');

/** Lets the open or close (and its animations, none here) run through. */
const settle = async () => {
  for (let i = 0; i < 5; i++) {
    await nextTick();
    await Promise.resolve();
  }
};

function pointerDown(target: EventTarget, pointerType = 'mouse') {
  target.dispatchEvent(
    new PointerEvent('pointerdown', { bubbles: true, pointerType }),
  );
}

/** A press on the backdrop: on the dialog itself, outside its box. */
function pressBackdrop(el: HTMLDialogElement) {
  const at = { bubbles: true, clientX: 5, clientY: 5 };
  el.dispatchEvent(new PointerEvent('pointerdown', at));
  el.dispatchEvent(new MouseEvent('click', at));
}

describe('AppDialog', () => {
  afterEach(unmountAll);

  it('renders nothing while closed', async () => {
    mountDialog({ open: false });
    await settle();
    expect(dialog()).toBeNull();
  });

  it('opens as a modal <dialog> named by its title and description', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    mountDialog({ open: true });
    await settle();

    const el = dialog()!;
    expect(showModal).toHaveBeenCalledOnce();
    expect(el.open).toBe(true);
    const title = document.getElementById(el.getAttribute('aria-labelledby')!);
    const description = document.getElementById(
      el.getAttribute('aria-describedby')!,
    );
    expect(title?.textContent?.trim()).toBe('Hello');
    expect(description?.textContent?.trim()).toBe('A test dialog');
    expect(el.querySelector('#inside')).not.toBeNull();
    showModal.mockRestore();
  });

  it('keeps the name when the content slot replaces the header', async () => {
    mountDialog({ open: true }, { content: () => h('p', 'Just content') });
    await settle();
    const el = dialog()!;
    expect(
      document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent,
    ).toContain('Hello');
    expect(el.textContent).toContain('Just content');
  });

  it('takes role="alertdialog" for confirms', async () => {
    mountDialog({ open: true, role: 'alertdialog' });
    await settle();
    expect(dialog()!.getAttribute('role')).toBe('alertdialog');
  });

  it('opens a non-modal window with show()', async () => {
    const show = vi.spyOn(HTMLDialogElement.prototype, 'show');
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    mountDialog({ open: true, modal: false });
    await settle();
    expect(show).toHaveBeenCalledOnce();
    expect(showModal).not.toHaveBeenCalled();
    show.mockRestore();
    showModal.mockRestore();
  });

  it('asks to close on Escape (the cancel event), and stays open itself', async () => {
    const wrapper = mountDialog({ open: true });
    await settle();
    const cancel = new Event('cancel', { cancelable: true });
    dialog()!.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it('ignores Escape when not dismissible', async () => {
    const wrapper = mountDialog({ open: true, dismissible: false });
    await settle();
    const cancel = new Event('cancel', { cancelable: true });
    dialog()!.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });

  it('closes on a backdrop click but not on a click inside', async () => {
    const wrapper = mountDialog({ open: true });
    await settle();
    const inside = document.getElementById('inside')!;
    pointerDown(inside);
    inside.click();
    expect(wrapper.emitted('update:open')).toBeUndefined();

    pressBackdrop(dialog()!);
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it('keeps open on a backdrop click when not dismissible', async () => {
    const wrapper = mountDialog({ open: true, dismissible: false });
    await settle();
    pressBackdrop(dialog()!);
    expect(wrapper.emitted('update:open')).toBeUndefined();
  });

  it('the close button asks to close; close: false hides it', async () => {
    const wrapper = mountDialog({ open: true });
    await settle();
    dialog()!.querySelector<HTMLButtonElement>('[data-slot=close]')!.click();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);

    unmountAll();
    mountDialog({ open: true, close: false });
    await settle();
    expect(dialog()!.querySelector('[data-slot=close]')).toBeNull();
  });

  it('hands the footer a close function', async () => {
    const wrapper = mountDialog(
      { open: true },
      {
        footer: ({ close }: { close: () => void }) =>
          h('button', { id: 'done', onClick: close }, 'Done'),
      },
    );
    await settle();
    document.getElementById('done')!.click();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  describe('non-modal', () => {
    it.each(['mouse', 'touch'])(
      'closes on a %s press outside, not inside',
      async (pointerType) => {
        const outside = document.createElement('button');
        document.body.append(outside);
        const wrapper = mountDialog({ open: true, modal: false });
        await settle();

        pointerDown(document.getElementById('inside')!, pointerType);
        expect(wrapper.emitted('update:open')).toBeUndefined();
        pointerDown(outside, pointerType);
        expect(wrapper.emitted('update:open')).toEqual([[false]]);
      },
    );

    it('closes on Escape', async () => {
      const wrapper = mountDialog({ open: true, modal: false });
      await settle();
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(wrapper.emitted('update:open')).toEqual([[false]]);
    });

    it('ignores outside presses and Escape when not dismissible', async () => {
      const wrapper = mountDialog({
        open: true,
        modal: false,
        dismissible: false,
      });
      await settle();
      pointerDown(document.body);
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(wrapper.emitted('update:open')).toBeUndefined();
    });

    it('only the window on top closes on Escape', async () => {
      const below = mountDialog({ open: true, modal: false });
      await settle();
      const above = mountDialog({ open: true, modal: false, title: 'Top' });
      await settle();
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      expect(above.emitted('update:open')).toEqual([[false]]);
      expect(below.emitted('update:open')).toBeUndefined();
    });
  });

  it('closes: emits after:leave and unmounts its content', async () => {
    const close = vi.spyOn(HTMLDialogElement.prototype, 'close');
    const wrapper = mountDialog({ open: true });
    await settle();
    expect(wrapper.emitted('after:enter')).toHaveLength(1);

    await wrapper.setProps({ open: false });
    await settle();
    expect(close).toHaveBeenCalled();
    expect(wrapper.emitted('after:leave')).toHaveLength(1);
    expect(dialog()).toBeNull();
    close.mockRestore();
  });

  // #229: a button that had focus inside was disabled or went away.
  describe('when focus fell to the body', () => {
    async function closeWithFocusLost(props: Props) {
      const opener = document.createElement('button');
      document.body.append(opener);
      opener.focus();
      const wrapper = mountDialog({ open: true, ...props });
      await settle();
      document.getElementById('inside')!.focus();
      document.getElementById('inside')!.remove();
      expect(document.activeElement).toBe(document.body);

      await wrapper.setProps({ open: false });
      await settle();
      return opener;
    }

    it('hands focus back to the opener', async () => {
      const opener = await closeWithFocusLost({ modal: false });
      expect(document.activeElement).toBe(opener);
    });

    it('leaves it unless asked to return focus', async () => {
      const opener = await closeWithFocusLost({
        modal: false,
        returnFocus: false,
      });
      expect(document.activeElement).not.toBe(opener);
    });
  });

  it('with returnFocus false, lets go of focus inside before closing', async () => {
    const wrapper = mountDialog({
      open: true,
      modal: false,
      returnFocus: false,
    });
    await settle();
    const inside = document.getElementById('inside')!;
    inside.focus();
    await wrapper.setProps({ open: false });
    await settle();
    expect(document.activeElement).not.toBe(inside);
  });

  it('follows a native close it did not ask for', async () => {
    const wrapper = mountDialog({ open: true });
    await settle();
    dialog()!.close();
    expect(wrapper.emitted('update:open')).toEqual([[false]]);
  });

  it("portals nested menus into itself, and the toasts into the top modal's layer", async () => {
    let target: Ref<unknown> | undefined;
    const Probe = defineComponent({
      setup() {
        target = inject(portalTargetInjectionKey);
        return () => h('span');
      },
    });
    mountDialog({ open: true }, { body: () => h(Probe) });
    await settle();

    const layer = dialog()!.querySelector('[data-slot=layer]');
    expect(layer).not.toBeNull();
    expect(target?.value).toBe(layer);
    expect(topModalLayer.value).toBe(layer);

    unmountAll();
    await settle();
    expect(topModalLayer.value).toBeNull();
  });

  it('a non-modal window is not where toasts go', async () => {
    mountDialog({ open: true, modal: false });
    await settle();
    expect(topModalLayer.value).toBeNull();
  });
});
