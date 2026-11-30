import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import LayoutMenu from '~/components/layout/Menu.vue';
import { useTourStore } from '~/features/tour';
import { afterMount, mountInApp, unmountAll } from '../../fixtures/mount';

const online = ref(true);
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useOnline: () => online,
}));

const item = (label: string) =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find(
    (el) => el.textContent?.trim() === label,
  );

async function openMenu() {
  mountInApp(LayoutMenu);
  await afterMount();
  document.querySelector<HTMLButtonElement>('[title="Open menu"]')!.click();
  await flushPromises();
}

describe('the app menu', () => {
  afterEach(() => {
    unmountAll();
    online.value = true;
  });

  it('starts the tour (#110)', async () => {
    await openMenu();

    item('Tour')!.click();
    await flushPromises();

    expect(useTourStore().running).toBe(true);
  });

  it('disables the tour offline, saying why (#110)', async () => {
    online.value = false;
    await openMenu();

    const tour = item('Tour')!;
    expect(tour.getAttribute('aria-disabled')).toBe('true');
    expect(tour.title).toMatch(/offline/i);

    tour.click();
    await flushPromises();
    expect(useTourStore().running).toBe(false);
  });
});
