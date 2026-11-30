import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { h } from 'vue';
import AppCombobox, {
  type AppComboboxGroup,
} from '~/components/shared/AppCombobox.vue';
import { afterMount, mountInApp, unmountAll } from '../../fixtures/mount';

const input = () => document.querySelector<HTMLInputElement>('input')!;
const listbox = () => document.querySelector<HTMLElement>('[role=listbox]')!;
const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role=option]'),
];
const optionLabels = () =>
  options().map((o) => o.querySelector('[data-label]')?.textContent?.trim());
const active = () => {
  const id = input().getAttribute('aria-activedescendant');
  return id ? document.getElementById(id) : null;
};
const activeLabel = () =>
  active()?.querySelector('[data-label]')?.textContent?.trim();

function press(key: string) {
  const e = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  });
  input().dispatchEvent(e);
  return e;
}

async function type(text: string) {
  input().value = text;
  input().dispatchEvent(new Event('input', { bubbles: true }));
  await flushPromises();
}

async function mountCombobox(
  groups: AppComboboxGroup[] = commands(vi.fn()),
  props: Record<string, unknown> = {},
  slots: Record<string, unknown> = {},
) {
  const onSelect = vi.fn();
  const wrapper = mountInApp(AppCombobox, {
    props: { groups, label: 'Search commands', onSelect, ...props },
    slots,
  });
  await afterMount();
  await flushPromises();
  return { wrapper, onSelect };
}

function commands(run: (label: string) => void): AppComboboxGroup[] {
  const item = (label: string, description?: string) => ({
    label,
    description,
    onSelect: () => run(label),
  });
  return [
    {
      id: 'board',
      label: 'Board',
      items: [item('Clear board'), item('Find on board', 'By name or text')],
    },
    {
      id: 'cards',
      label: 'Cards',
      items: [
        item('Add card'),
        {
          label: 'Copy',
          onSelect: () => run('Copy'),
          children: [item('Copy: card only'), item('Copy: everything')],
        },
      ],
    },
  ];
}

describe('AppCombobox (#307)', () => {
  afterEach(unmountAll);

  it('is a combobox controlling a listbox of grouped options', async () => {
    await mountCombobox();
    expect(input().getAttribute('role')).toBe('combobox');
    expect(input().getAttribute('aria-label')).toBe('Search commands');
    expect(input().getAttribute('aria-autocomplete')).toBe('list');
    expect(input().getAttribute('aria-controls')).toBe(listbox().id);
    expect(input().getAttribute('aria-expanded')).toBe('true');
    const groups = [...listbox().querySelectorAll('[role=group]')];
    expect(groups).toHaveLength(2);
    const label = document.getElementById(
      groups[0]!.getAttribute('aria-labelledby')!,
    );
    expect(label?.textContent?.trim()).toBe('Board');
    expect(optionLabels()).toEqual([
      'Clear board',
      'Find on board',
      'Add card',
      'Copy',
    ]);
  });

  it('starts on the first option, and the arrow keys move it', async () => {
    await mountCombobox();
    expect(activeLabel()).toBe('Clear board');
    expect(active()?.getAttribute('aria-selected')).toBe('true');

    press('ArrowDown');
    press('ArrowDown');
    await flushPromises();
    expect(activeLabel()).toBe('Add card');
    // Only the active one is selected.
    expect(
      options().filter((o) => o.getAttribute('aria-selected') === 'true'),
    ).toEqual([active()]);

    press('ArrowUp');
    await flushPromises();
    expect(activeLabel()).toBe('Find on board');
  });

  it('stops at either end', async () => {
    await mountCombobox();
    press('ArrowUp');
    await flushPromises();
    expect(activeLabel()).toBe('Clear board');
    for (let i = 0; i < 6; i++) press('ArrowDown');
    await flushPromises();
    expect(activeLabel()).toBe('Copy');
  });

  it('runs the active option on Enter', async () => {
    const run = vi.fn();
    const { onSelect } = await mountCombobox(commands(run));
    press('ArrowDown');
    const e = press('Enter');
    await flushPromises();
    expect(e.defaultPrevented).toBe(true);
    expect(run).toHaveBeenCalledWith('Find on board');
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ label: 'Find on board' }),
    );
  });

  it('runs an option on a click', async () => {
    const run = vi.fn();
    await mountCombobox(commands(run));
    options()[2]!.click();
    expect(run).toHaveBeenCalledWith('Add card');
  });

  it('filters and ranks as you type, from the best match', async () => {
    await mountCombobox();
    await type('card');
    expect(optionLabels()).toEqual(['Add card']);
    expect(activeLabel()).toBe('Add card');

    await type('text');
    // In the description.
    expect(optionLabels()).toEqual(['Find on board']);
  });

  it('marks what matched', async () => {
    await mountCombobox();
    await type('boa');
    const marks = [...listbox().querySelectorAll('mark')].map(
      (m) => m.textContent,
    );
    expect(marks).toEqual(['boa', 'boa']);
  });

  it('says when nothing matches, and the list is collapsed', async () => {
    await mountCombobox();
    await type('xyz');
    expect(options()).toHaveLength(0);
    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().hasAttribute('aria-activedescendant')).toBe(false);
    expect(document.body.textContent).toContain('No matching data for “xyz”');
  });

  it('shows its own empty state', async () => {
    await mountCombobox(
      [{ id: 'cards', items: [], ignoreFilter: true }],
      {},
      {
        empty: ({ searchTerm }: { searchTerm: string }) =>
          `None: ${searchTerm}`,
      },
    );
    await type('elf');
    expect(document.body.textContent).toContain('None: elf');
  });

  it('leaves a group that ignores the filter unfiltered', async () => {
    await mountCombobox([
      {
        id: 'cards',
        ignoreFilter: true,
        items: [{ label: 'Llanowar Elves' }, { label: 'Elvish Mystic' }],
      },
    ]);
    await type('zzz');
    expect(optionLabels()).toEqual(['Llanowar Elves', 'Elvish Mystic']);
  });

  it('opens choices as a page of their own, and goes back', async () => {
    const run = vi.fn();
    const { onSelect } = await mountCombobox(commands(run));
    await type('copy');
    press('Enter');
    await flushPromises();
    expect(run).not.toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    expect(input().value).toBe('');
    expect(optionLabels()).toEqual(['Copy: card only', 'Copy: everything']);
    expect(activeLabel()).toBe('Copy: card only');

    // Backspace in an empty box goes back.
    press('Backspace');
    await flushPromises();
    expect(optionLabels()).toHaveLength(4);

    options()[3]!.click();
    await flushPromises();
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Back"]')!
      .click();
    await flushPromises();
    expect(optionLabels()).toHaveLength(4);
  });

  it('on Escape, clears the box, then goes back, then lets it close', async () => {
    await mountCombobox();
    options()[3]!.click();
    await flushPromises();
    await type('every');

    const clear = press('Escape');
    await flushPromises();
    expect(clear.defaultPrevented).toBe(true);
    expect(input().value).toBe('');
    expect(optionLabels()).toEqual(['Copy: card only', 'Copy: everything']);

    const back = press('Escape');
    await flushPromises();
    expect(back.defaultPrevented).toBe(true);
    expect(optionLabels()).toHaveLength(4);

    // Left to the window it's in, to close.
    expect(press('Escape').defaultPrevented).toBe(false);
  });

  it('keeps its search term in a model', async () => {
    const { wrapper } = await mountCombobox(commands(vi.fn()), {
      searchTerm: 'find',
      'onUpdate:searchTerm': (v: string) => wrapper.setProps({ searchTerm: v }),
    });
    expect(input().value).toBe('find');
    expect(optionLabels()).toEqual(['Find on board']);
    await type('clear');
    expect(wrapper.props('searchTerm')).toBe('clear');
  });

  it('renders a slot before each item', async () => {
    const elves = { label: 'Llanowar Elves', art: 'elves.jpg' };
    await mountCombobox(
      [{ id: 'cards', items: [elves] }],
      {},
      {
        'item-leading': ({ item }: { item: { art: string } }) =>
          h('img', { src: item.art, alt: '' }),
      },
    );
    expect(options()[0]!.querySelector('img')?.getAttribute('src')).toBe(
      'elves.jpg',
    );
  });

  it('shows a spinner while loading', async () => {
    await mountCombobox(commands(vi.fn()), { loading: true });
    expect(document.querySelector('.animate-spin')).not.toBeNull();
  });
});
