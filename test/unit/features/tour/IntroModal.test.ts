import { flushPromises } from '@vue/test-utils';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import { useTourStore } from '~/features/tour';
import IntroModal from '~/features/tour/components/IntroModal.vue';
import { buttonNamed, mountInApp, unmountAll } from '../../fixtures/mount';

const online = ref(true);
vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@vueuse/core')>()),
  useOnline: () => online,
}));

async function mountIntro() {
  const tour = useTourStore();
  mountInApp(IntroModal);
  await flushPromises();
  return tour;
}

describe('IntroModal (#110)', () => {
  afterEach(() => {
    unmountAll();
    online.value = true;
  });

  it('welcomes a first-time visitor', async () => {
    await mountIntro();
    expect(document.body.textContent).toContain('Welcome to MTG Harmony');
    expect(
      document.querySelector('a[href^="https://scryfall.com/"]')?.textContent,
    ).toContain('Discord, Lord of Disharmony');
  });

  it('opens with Take the tour focused, not the link', async () => {
    await mountIntro();
    expect(buttonNamed('Take the tour').hasAttribute('autofocus')).toBe(true);
  });

  it('Skip closes it for good', async () => {
    const tour = await mountIntro();

    buttonNamed('Skip').click();
    await flushPromises();

    expect(tour.introOpen).toBe(false);
    expect(tour.seen).toBe(true);
    expect(tour.running).toBe(false);
  });

  it('closing it any other way, such as Escape, counts as Skip', async () => {
    const tour = await mountIntro();

    document
      .querySelector('dialog')!
      .dispatchEvent(new Event('cancel', { cancelable: true }));
    await flushPromises();

    expect(tour.introOpen).toBe(false);
    expect(tour.seen).toBe(true);
  });

  it('Take the tour starts it, not yet seen', async () => {
    const tour = await mountIntro();

    buttonNamed('Take the tour').click();
    await flushPromises();

    expect(tour.introOpen).toBe(false);
    expect(tour.running).toBe(true);
    expect(tour.seen).toBe(false);
  });

  it('offline, the tour is disabled and says why', async () => {
    online.value = false;
    await mountIntro();

    const button = buttonNamed('Take the tour');
    expect(button.disabled).toBe(true);
    expect(button.title).toMatch(/offline/i);
  });
});
