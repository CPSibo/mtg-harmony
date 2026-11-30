import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, vi } from 'vitest';
import { flushSaves } from '~/composables/useLocalStorage';

// Each test gets empty storage (no pending saves), real timers and a fresh Pinia, so stores
// start from their defaults.
beforeEach(() => {
  // Saves are debounced at module level; don't let one test's land in the next.
  flushSaves();
  localStorage.clear();
  // A fresh, empty IndexedDB (happy-dom has none).
  globalThis.indexedDB = new IDBFactory();
  vi.useRealTimers();
  setActivePinia(createPinia());
});

// happy-dom has no Popover API (AppMenu, #306). Enough of it to show, hide
// and announce both, as `beforetoggle` does. Light dismiss is the e2e tests'.
if (!('showPopover' in HTMLElement.prototype)) {
  const toggle = (el: HTMLElement, open: boolean) => {
    if (el.hasAttribute('data-popover-open') === open) return;
    const event = Object.assign(new Event('beforetoggle'), {
      oldState: open ? 'closed' : 'open',
      newState: open ? 'open' : 'closed',
    });
    el.toggleAttribute('data-popover-open', open);
    el.dispatchEvent(event);
  };
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      toggle(this, true);
    },
    hidePopover(this: HTMLElement) {
      toggle(this, false);
    },
  });
}
