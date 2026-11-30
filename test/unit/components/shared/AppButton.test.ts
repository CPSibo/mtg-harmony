import { afterEach, describe, expect, it } from 'vitest';
import AppButton from '~/components/shared/AppButton.vue';
import { mountInApp, unmountAll } from '../../fixtures/mount';

const button = (props: Record<string, unknown> = {}, slot?: string) =>
  mountInApp(AppButton, {
    props,
    slots: slot === undefined ? {} : { default: slot },
  }).element as HTMLElement;

// #304: one <button> in place of UButton's five components.
describe('AppButton', () => {
  afterEach(unmountAll);

  it('is a single button that does not submit', () => {
    const el = button({ label: 'Save' });

    expect(el.tagName).toBe('BUTTON');
    expect(el.getAttribute('type')).toBe('button');
    expect(el.textContent?.trim()).toBe('Save');
  });

  it('shows a leading and a trailing icon, sized for the button', () => {
    const el = button({
      label: 'Style',
      icon: 'i-lucide-palette',
      trailingIcon: 'i-lucide-chevron-down',
      size: 'xl',
    });

    const icons = el.querySelectorAll('[aria-hidden="true"]');
    expect([...icons].map((i) => [...i.classList])).toEqual([
      ['i-lucide-palette', 'size-6', 'shrink-0'],
      ['i-lucide-chevron-down', 'size-6', 'shrink-0'],
    ]);
  });

  it('takes extra content before and after the label', () => {
    const el = mountInApp(AppButton, {
      props: { icon: 'i-lucide-search' },
      slots: { trailing: '<kbd>/</kbd>' },
    }).element as HTMLElement;

    expect(el.innerHTML).toMatch(/i-lucide-search.*<kbd>\/<\/kbd>/);
    expect(
      mountInApp(AppButton, {
        props: { icon: 'i-lucide-x', label: 'Go' },
        slots: { leading: '<b>!</b>' },
      }).element.innerHTML,
    ).toMatch(/^<b>!<\/b><span class="truncate">Go<\/span>/);
  });

  it('takes its colors from the color and variant', () => {
    const el = button({ label: 'Go', color: 'error', variant: 'soft' });

    expect(el.className).toContain('[--btn:var(--ui-error)]');
    expect(el.className).toContain('bg-(--btn)/10');
  });

  it('uses the neutral colors for neutral', () => {
    const el = button({ label: 'Go', color: 'neutral', variant: 'ghost' });

    expect(el.className).toContain('text-default hover:bg-elevated');
    expect(el.className).not.toContain('--btn');
  });

  it('defaults to a medium solid primary button', () => {
    const el = button({ label: 'Go' });

    expect(el.className).toContain('[--btn:var(--ui-primary)]');
    expect(el.className).toContain('text-inverted bg-(--btn)');
    expect(el.className).toContain('px-2.5 py-1.5 text-sm');
  });

  it('is square with only an icon', () => {
    expect(button({ icon: 'i-lucide-x', size: 'xl' }).className).toContain(
      'p-2',
    );
    expect(button({ icon: 'i-lucide-x', size: 'xl' }).className).not.toContain(
      'px-3',
    );
    expect(button({ size: 'xl' }, 'Text').className).toContain('px-3 py-2');
  });

  it('can fill its width, centered', () => {
    const el = button({
      label: '+1/+1',
      trailingIcon: 'i-lucide-x',
      block: true,
    });

    expect(el.className).toContain('w-full justify-center');
    expect(el.querySelector('.i-lucide-x')!.className).toContain('ms-auto');
  });

  it('can be round', () => {
    const el = button({ icon: 'i-lucide-x', round: true });

    expect(el.className).toContain('rounded-full');
    expect(el.className).not.toContain('rounded-md');
  });

  it('spins in place of its icon and is disabled while loading', () => {
    const el = button({ label: 'Load', icon: 'i-lucide-x', loading: true });

    expect(el.hasAttribute('disabled')).toBe(true);
    expect(el.querySelector('.i-lucide-x')).toBeNull();
    expect(el.querySelector('.i-lucide-loader-circle.animate-spin')).not.toBe(
      null,
    );
  });

  it('opens a link in a new tab when given `to`', () => {
    const el = button({ label: 'Scryfall', to: 'https://scryfall.com/x' });

    expect(el.tagName).toBe('A');
    expect(el.getAttribute('href')).toBe('https://scryfall.com/x');
    expect(el.getAttribute('target')).toBe('_blank');
    expect(el.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('passes other attributes to the button', () => {
    const el = button({ icon: 'i-lucide-x', 'aria-label': 'Close' });

    expect(el.getAttribute('aria-label')).toBe('Close');
  });
});
