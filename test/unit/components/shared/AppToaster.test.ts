import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AppToaster from '~/components/shared/AppToaster.vue';
import { useToast } from '~/composables/useToast';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

const items = () => [...document.querySelectorAll('[data-toast]')];
const texts = () => items().map((li) => li.textContent?.trim());
const region = () =>
  document.querySelector<HTMLElement>('[role="region"][aria-label]')!;

// #308: the app's own toasts, in place of Nuxt UI's.
describe('AppToaster', () => {
  const toast = useToast();

  beforeEach(() => {
    vi.useFakeTimers();
    // The toasts are module state, shared by every test.
    toast.clear();
    mountInApp(AppToaster);
  });
  afterEach(() => {
    unmountAll();
    vi.useRealTimers();
  });

  it('shows a toast in a region named Notifications', async () => {
    toast.add({ title: 'Board cleared', description: 'All of it' });
    await flushPromises();
    expect(region().getAttribute('aria-label')).toMatch(/notifications/i);
    expect(texts()).toEqual([expect.stringContaining('Board cleared')]);
    expect(texts()[0]).toContain('All of it');
  });

  it('announces politely, and errors assertively', async () => {
    toast.add({ title: 'Copied to clipboard', color: 'success' });
    toast.add({ title: 'Could not save', color: 'error' });
    await flushPromises();
    const list = document.querySelector('[aria-live="polite"]')!;
    const [copied, failed] = items();
    expect(list.contains(copied!)).toBe(true);
    expect(copied!.getAttribute('role')).toBeNull();
    expect(failed!.getAttribute('role')).toBe('alert');
  });

  it('closes after its duration, 5 seconds unless it says', async () => {
    toast.add({ title: 'Default' });
    toast.add({ title: 'Short', duration: 1000 });
    toast.add({ title: 'Stays', duration: 0 });
    await flushPromises();
    vi.advanceTimersByTime(1500);
    await flushPromises();
    expect(texts()).toEqual(['Default', 'Stays']);
    vi.advanceTimersByTime(4000);
    await flushPromises();
    expect(texts()).toEqual(['Stays']);
  });

  it('pauses while hovered or focused', async () => {
    toast.add({ title: 'Tapped 3 cards', duration: 1000 });
    await flushPromises();
    region().dispatchEvent(new MouseEvent('mouseenter'));
    await flushPromises();
    vi.advanceTimersByTime(5000);
    await flushPromises();
    expect(texts()).toEqual(['Tapped 3 cards']);

    region().dispatchEvent(new MouseEvent('mouseleave'));
    region().dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    await flushPromises();
    vi.advanceTimersByTime(5000);
    await flushPromises();
    expect(texts()).toEqual(['Tapped 3 cards']);

    region().dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    await flushPromises();
    vi.advanceTimersByTime(1000);
    await flushPromises();
    expect(texts()).toEqual([]);
  });

  it('bumps a toast added again under its id, and restarts its time', async () => {
    toast.add({ id: 'tap', title: 'Tapped 2 cards', duration: 1000 });
    await flushPromises();
    vi.advanceTimersByTime(800);
    toast.add({ id: 'tap', title: 'Tapped 3 cards', duration: 1000 });
    await flushPromises();
    expect(texts()).toEqual(['Tapped 3 cards']);
    expect(items()[0]!.getAttribute('data-pulsing')).toBe('odd');

    vi.advanceTimersByTime(800);
    await flushPromises();
    expect(texts()).toEqual(['Tapped 3 cards']);
    vi.advanceTimersByTime(300);
    await flushPromises();
    expect(texts()).toEqual([]);
  });

  it('keeps the newest five', async () => {
    for (let i = 1; i <= 7; i++) toast.add({ title: `Toast ${i}` });
    await flushPromises();
    expect(texts()).toEqual([
      'Toast 3',
      'Toast 4',
      'Toast 5',
      'Toast 6',
      'Toast 7',
    ]);
  });

  it('runs an action, then closes', async () => {
    const undo = vi.fn();
    toast.add({
      title: 'Board cleared',
      actions: [{ label: 'Undo', icon: 'i-lucide-undo-2', onClick: undo }],
    });
    await flushPromises();
    buttonNamed('Undo').click();
    await flushPromises();
    expect(undo).toHaveBeenCalledOnce();
    expect(items()).toEqual([]);
  });

  it('closes with its Close button, or not at all with `close: false`', async () => {
    toast.add({ title: 'Closable' });
    toast.add({ title: 'Update', close: false, duration: 0 });
    await flushPromises();
    const closes = document.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="Close"]',
    );
    expect(closes).toHaveLength(1);
    closes[0]!.click();
    await flushPromises();
    expect(texts()).toEqual(['Update']);
  });

  it('closes the focused toast with Escape', async () => {
    toast.add({ title: 'Board cleared', actions: [{ label: 'Undo' }] });
    await flushPromises();
    const undo = buttonNamed('Undo');
    undo.focus();
    undo.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await flushPromises();
    expect(items()).toEqual([]);
  });

  it('removes a toast by id', async () => {
    toast.add({ id: 'update', title: 'A new version', duration: 0 });
    await flushPromises();
    toast.remove('update');
    await flushPromises();
    expect(items()).toEqual([]);
  });
});
