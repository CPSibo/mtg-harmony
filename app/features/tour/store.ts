import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { useLocalStorage } from '~/composables/useLocalStorage';

interface TourState {
  /** Whether the intro was skipped or the tour finished or skipped. */
  seen: boolean;
}

const STORAGE_KEY = 'mtg-harmony_tour';
/** Bump when the saved shape changes (#154). */
const SAVE_VERSION = 1;

/** Why the tour can't start offline: its demo card comes from Scryfall. */
export const TOUR_OFFLINE_MESSAGE =
  "You're offline. The tour fetches its demo card when you're back online.";

/**
 * The intro and tour (#110). The intro opens on a visit until the tour has
 * been seen: skipped, finished, or the intro closed. The tour itself
 * (`session.ts`) loads with its overlay, the first time it runs.
 */
export const useTourStore = defineStore('tour', () => {
  const seen = ref(false);
  const introOpen = ref(false);
  /** Whether the tour's overlay is up. */
  const running = ref(false);

  /** Starts the tour, from the intro or the menu. Seen once it ends. */
  function start() {
    introOpen.value = false;
    running.value = true;
  }

  /** Ends the intro or the tour for good, finished or skipped. */
  function markSeen() {
    seen.value = true;
    introOpen.value = false;
    running.value = false;
  }

  /** Ends the tour without counting it as seen, as when it can't start. */
  function stop() {
    running.value = false;
  }

  /** Back to a fresh install, for Reset app: the next visit shows the intro. */
  function reset() {
    seen.value = false;
  }

  function save() {
    const { save: persist } = useLocalStorage();
    persist(STORAGE_KEY, { seen: seen.value }, SAVE_VERSION);
  }

  function load(): boolean {
    const { load: retrieve } = useLocalStorage();
    const data = retrieve<Partial<TourState>>(STORAGE_KEY, SAVE_VERSION);
    if (!data) return false;
    if (typeof data.seen === 'boolean') seen.value = data.seen;
    return true;
  }

  load();
  introOpen.value = !seen.value;

  watch(seen, save);

  return { seen, introOpen, running, start, markSeen, stop, reset };
});
