import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEventLogStore } from '~/features/eventLog';
import EventLogWindow from '~/features/eventLog/components/EventLogWindow.vue';
import { makeCard } from '../../fixtures/cards';
import { mountInApp, unmountAll } from '../../fixtures/mount';

describe('EventLogWindow', () => {
  afterEach(() => {
    unmountAll();
    vi.useRealTimers();
  });

  // #343: "today" was the day the app was opened.
  it('dates entries by the day it is now, after midnight too', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 20, 23, 50));
    const log = useEventLogStore();
    log.record('cast', { card: makeCard({ name: 'Late Bear' }) });
    log.windowIsOpen = true;
    mountInApp(EventLogWindow);
    await flushPromises();
    const yesterday = new Date(2026, 11, 20).toLocaleDateString();
    const today = new Date(2026, 11, 21).toLocaleDateString();
    expect(document.body.textContent).toContain('Late Bear');
    expect(document.body.textContent).not.toContain(yesterday);

    vi.setSystemTime(new Date(2026, 11, 21, 0, 10));
    log.record('cast', { card: makeCard({ name: 'Early Bear' }) });
    await flushPromises();

    expect(document.body.textContent).toContain('Early Bear');
    expect(document.body.textContent).toContain(yesterday);
    expect(document.body.textContent).not.toContain(today);
  });
});
