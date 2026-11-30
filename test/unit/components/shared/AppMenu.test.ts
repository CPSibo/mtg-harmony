import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import { afterMount, mountInApp, unmountAll } from '../../fixtures/mount';

const items = () => [
  ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
];
const focusedLabel = () => document.activeElement?.textContent?.trim();
const menuEl = () => document.querySelector<HTMLElement>('[role="menu"]')!;
const trigger = () => document.querySelector<HTMLButtonElement>('#trigger')!;

function press(key: string, target = document.activeElement!) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
}

async function mountMenu(onSelect = vi.fn()) {
  const item = (label: string): AppMenuItem => ({
    label,
    onSelect: () => onSelect(label),
  });
  const wrapper = mountInApp(AppMenu, {
    props: {
      groups: [
        [item('Settings'), item('Event log')],
        [item('Clear board'), item('New game')],
      ],
    },
    slots: { default: () => h('button', { id: 'trigger' }, 'Open menu') },
  });
  await afterMount();
  return { wrapper, onSelect };
}

/** A click from Enter or Space: `detail` is 0. */
async function openFromKeyboard() {
  trigger().focus();
  trigger().dispatchEvent(
    new MouseEvent('click', { bubbles: true, detail: 0 }),
  );
  await flushPromises();
}

describe('AppMenu (#306)', () => {
  afterEach(unmountAll);

  it('marks its trigger as a menu button', async () => {
    await mountMenu();
    await openFromKeyboard();
    expect(trigger().getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger().getAttribute('aria-expanded')).toBe('true');
    expect(trigger().getAttribute('aria-controls')).toBe(menuEl().id);
    expect(menuEl().getAttribute('aria-labelledby')).toBe(trigger().id);
  });

  it('renders its items only while open', async () => {
    await mountMenu();
    expect(items()).toHaveLength(0);
    await openFromKeyboard();
    expect(items()).toHaveLength(4);
  });

  it('from the keyboard, focuses the first item', async () => {
    await mountMenu();
    await openFromKeyboard();
    expect(focusedLabel()).toBe('Settings');
  });

  it('from a pointer, focuses the menu, and Arrow Down then the first item', async () => {
    await mountMenu();
    trigger().dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 }),
    );
    await flushPromises();
    expect(document.activeElement).toBe(menuEl());
    press('ArrowDown');
    expect(focusedLabel()).toBe('Settings');
  });

  it('Arrow Up on the trigger opens it at the last item', async () => {
    await mountMenu();
    trigger().focus();
    press('ArrowUp');
    await flushPromises();
    expect(focusedLabel()).toBe('New game');
  });

  it('moves with the arrow keys across groups, wrapping, and Home and End', async () => {
    await mountMenu();
    await openFromKeyboard();
    press('ArrowDown');
    press('ArrowDown');
    expect(focusedLabel()).toBe('Clear board');
    press('End');
    expect(focusedLabel()).toBe('New game');
    press('ArrowDown');
    expect(focusedLabel()).toBe('Settings');
    press('ArrowUp');
    expect(focusedLabel()).toBe('New game');
    press('Home');
    expect(focusedLabel()).toBe('Settings');
  });

  it('jumps to an item by its first letters, and on to the next with the same letter', async () => {
    await mountMenu();
    await openFromKeyboard();
    press('n');
    expect(focusedLabel()).toBe('New game');
    press('e');
    // "ne" still matches New game.
    expect(focusedLabel()).toBe('New game');
  });

  it('starts a new search after a pause', async () => {
    await mountMenu();
    await openFromKeyboard();
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    press('e');
    expect(focusedLabel()).toBe('Event log');
    now.mockReturnValue(1600);
    press('c');
    expect(focusedLabel()).toBe('Clear board');
    now.mockRestore();
  });

  it('moves on to the next item with a letter pressed again', async () => {
    mountInApp(AppMenu, {
      props: {
        groups: [[{ label: 'Copy card' }, { label: 'Copy everything' }]],
      },
      slots: { default: () => h('button', { id: 'trigger' }, 'Copy') },
    });
    await afterMount();
    await openFromKeyboard();
    press('c');
    expect(focusedLabel()).toBe('Copy everything');
    press('c');
    expect(focusedLabel()).toBe('Copy card');
  });

  it('selects with Enter, closes, and gives focus back to the trigger', async () => {
    const { onSelect } = await mountMenu();
    await openFromKeyboard();
    press('ArrowDown');
    press('Enter');
    await flushPromises();
    expect(onSelect).toHaveBeenCalledWith('Event log');
    expect(items()).toHaveLength(0);
    expect(document.activeElement).toBe(trigger());
    expect(trigger().getAttribute('aria-expanded')).toBe('false');
  });

  it('closes with Escape, back to the trigger, and the app never sees the key', async () => {
    const { onSelect } = await mountMenu();
    const onWindow = vi.fn();
    window.addEventListener('keydown', onWindow);
    await openFromKeyboard();
    press('Escape');
    await flushPromises();
    window.removeEventListener('keydown', onWindow);
    expect(items()).toHaveLength(0);
    expect(document.activeElement).toBe(trigger());
    expect(onSelect).not.toHaveBeenCalled();
    expect(onWindow).not.toHaveBeenCalled();
  });

  it('a second click on the trigger closes it', async () => {
    await mountMenu();
    await openFromKeyboard();
    trigger().dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 }),
    );
    await flushPromises();
    expect(items()).toHaveLength(0);
  });

  describe('checkbox items (#309)', () => {
    const checkboxes = () => [
      ...document.querySelectorAll<HTMLElement>('[role="menuitemcheckbox"]'),
    ];

    async function mountChecklist() {
      const checked = new Set(['Cast']);
      const groups = () => [
        ['Fetched', 'Cast', 'Removed'].map((label): AppMenuItem => ({
          label,
          checked: checked.has(label),
          onSelect: () => {
            if (!checked.delete(label)) checked.add(label);
            void wrapper.setProps({ groups: groups() });
          },
        })),
      ];
      const wrapper = mountInApp(AppMenu, {
        props: { groups: groups() },
        slots: { default: () => h('button', { id: 'trigger' }, 'Filter') },
      });
      await afterMount();
      return checked;
    }

    it('are checkboxes, marked checked or not', async () => {
      await mountChecklist();
      await openFromKeyboard();
      expect(items()).toHaveLength(0);
      expect(checkboxes().map((c) => c.getAttribute('aria-checked'))).toEqual([
        'false',
        'true',
        'false',
      ]);
    });

    it('stay open when toggled, with focus where it was', async () => {
      const checked = await mountChecklist();
      await openFromKeyboard();
      press('ArrowDown');
      press('Enter');
      await flushPromises();
      expect(checked).toEqual(new Set([]));
      expect(checkboxes()).toHaveLength(3);
      expect(checkboxes()[1]!.getAttribute('aria-checked')).toBe('false');
      expect(focusedLabel()).toBe('Cast');

      checkboxes()[0]!.click();
      await flushPromises();
      expect(checked).toEqual(new Set(['Fetched']));
      expect(checkboxes()[0]!.getAttribute('aria-checked')).toBe('true');
    });
  });

  describe('disabled items (#110)', () => {
    async function mountWithDisabled(onSelect = vi.fn()) {
      mountInApp(AppMenu, {
        props: {
          groups: [
            [
              { label: 'Settings', onSelect: () => onSelect('Settings') },
              {
                label: 'Tour',
                disabled: true,
                title: 'The tour needs a connection',
                onSelect: () => onSelect('Tour'),
              },
            ],
          ],
        },
        slots: { default: () => h('button', { id: 'trigger' }, 'Open menu') },
      });
      await afterMount();
      return onSelect;
    }

    it('stay listed, marked disabled, saying why', async () => {
      await mountWithDisabled();
      await openFromKeyboard();
      const tour = items()[1]!;
      expect(tour.textContent?.trim()).toBe('Tour');
      expect(tour.getAttribute('aria-disabled')).toBe('true');
      expect(tour.title).toBe('The tour needs a connection');
    });

    it('do nothing when chosen, and keep the menu open', async () => {
      const onSelect = await mountWithDisabled();
      await openFromKeyboard();
      items()[1]!.click();
      await flushPromises();
      expect(onSelect).not.toHaveBeenCalled();
      expect(items()).toHaveLength(2);
    });
  });
});
