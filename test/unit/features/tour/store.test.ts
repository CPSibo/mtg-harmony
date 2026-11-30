import { createPinia, setActivePinia } from 'pinia';
import { describe, expect, it } from 'vitest';
import { nextTick } from 'vue';
import { flushSaves } from '~/composables/useLocalStorage';
import { useTourStore } from '~/features/tour';

/** A fresh app on the same device: a new Pinia over the same storage. */
async function reopen() {
  await nextTick();
  flushSaves();
  setActivePinia(createPinia());
  return useTourStore();
}

describe('tour store (#110)', () => {
  it('opens the intro on the first visit', () => {
    const tour = useTourStore();
    expect(tour.seen).toBe(false);
    expect(tour.introOpen).toBe(true);
    expect(tour.running).toBe(false);
  });

  it('keeps the intro closed once the tour was seen', async () => {
    useTourStore().markSeen();

    const tour = await reopen();
    expect(tour.seen).toBe(true);
    expect(tour.introOpen).toBe(false);
  });

  it('shows the intro again after a visit that saw nothing', async () => {
    const tour = await reopen();
    expect(tour.introOpen).toBe(true);
  });

  it('starting the tour closes the intro without marking it seen', () => {
    const tour = useTourStore();
    tour.start();
    expect(tour.introOpen).toBe(false);
    expect(tour.running).toBe(true);
    expect(tour.seen).toBe(false);
  });

  it('marking it seen closes the intro and stops the tour', () => {
    const tour = useTourStore();
    tour.start();
    tour.markSeen();
    expect(tour.running).toBe(false);
    expect(tour.introOpen).toBe(false);
    expect(tour.seen).toBe(true);
  });

  it('reset forgets it was seen, for the next visit', async () => {
    useTourStore().markSeen();
    const tour = await reopen();

    tour.reset();
    expect(tour.seen).toBe(false);

    expect((await reopen()).introOpen).toBe(true);
  });
});
