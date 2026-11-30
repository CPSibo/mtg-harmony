import { computed, ref, shallowRef } from 'vue';
import { appMenu } from '~/components/layout/appMenu';
import { useToast } from '~/composables/useToast';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { onDeckOpen, useDiscordFetcherStore } from '~/features/discordFetcher';
import { useWidgetRegistry } from '~/features/widgets';
import type { BoardCard } from '~/types/PlayArea';
import { fetchDemoCard } from './demo';
import { TOUR_STEPS, type TourStepId } from './steps';
import { useTourStore } from './store';

/**
 * Runs the tour (#110): shows a demo card in On-deck, casts it to the board,
 * points at it, then at the menu. It leaves no trace: the demo card is
 * never logged, saved or undoable, and On-deck goes back to what it showed.
 */
export function useTourSession() {
  const tour = useTourStore();
  const board = useBattlefieldStore();
  const fetcher = useDiscordFetcherStore();
  const registry = useWidgetRegistry();
  const toast = useToast();

  /** The step showing, as an index into `TOUR_STEPS`; -1 before and after. */
  const index = ref(-1);
  const step = computed<TourStepId | null>(
    () => TOUR_STEPS[index.value]?.id ?? null,
  );
  /** The demo card's stack, while it's on the board. */
  const demoStackId = shallowRef<string | null>(null);

  let demo: BoardCard | null = null;
  let onDeckWasOpen = false;

  /**
   * Fetches the demo card and opens the first step. Without the card, it
   * says so and stops, not counted as seen.
   */
  async function start(): Promise<boolean> {
    try {
      demo = createBoardCard(await fetchDemoCard());
    } catch {
      toast.add({
        title: 'Could not start the tour',
        description: "Couldn't fetch its demo card from Scryfall.",
        color: 'error',
      });
      tour.stop();
      return false;
    }
    onDeckWasOpen = onDeckOpen.value;
    index.value = 0;
    enter('onDeck');
    return true;
  }

  function enter(id: TourStepId) {
    if (id === 'onDeck') {
      fetcher.showDemo(demo!);
      onDeckOpen.value = true;
    } else if (id === 'menu') appMenu.value?.open();
  }

  /** Undoes what `enter` did, going back or ending. */
  function leave(id: TourStepId) {
    if (id === 'onDeck') fetcher.endDemo();
    else if (id === 'menu') appMenu.value?.close();
  }

  /**
   * Casts the demo card as On-deck's Cast does, flight and all, when the
   * panel is up to run it; then On-deck shows what it did before.
   */
  function castDemo() {
    const before = new Set(board.stacks.map((s) => s.id));
    const command = registry.allCommands.find((c) => c.id === 'onDeck.cast');
    board.offTheRecord(() =>
      command ? command.execute() : fetcher.castToBoard(),
    );
    const stack = board.stacks.find((s) => !before.has(s.id));
    if (!stack) return;
    demoStackId.value = stack.id;
    board.setSaved(stack.id, false);
  }

  function removeDemo() {
    const id = demoStackId.value;
    if (!id) return;
    demoStackId.value = null;
    const stack = board.stacks.find((s) => s.id === id);
    if (stack) board.offTheRecord(() => board.removeCard(stack.primary));
    board.setSaved(id, true);
  }

  function next() {
    const from = step.value;
    if (!from) return;
    if (index.value === TOUR_STEPS.length - 1) return finish();
    // The demo card leaves On-deck by being cast: its own way back.
    if (from === 'onDeck') castDemo();
    else leave(from);
    index.value++;
    enter(step.value!);
  }

  function back() {
    const from = step.value;
    if (!from || index.value === 0) return;
    leave(from);
    index.value--;
    if (step.value === 'onDeck') removeDemo();
    enter(step.value!);
  }

  /** Ends the tour, finished or skipped, and puts everything back. */
  function finish() {
    const from = step.value;
    if (from) leave(from);
    index.value = -1;
    removeDemo();
    fetcher.endDemo();
    onDeckOpen.value = onDeckWasOpen;
    tour.markSeen();
  }

  return { index, step, demoStackId, start, next, back, finish };
}
