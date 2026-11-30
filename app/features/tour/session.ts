import { computed, ref, shallowRef } from 'vue';
import { appMenu } from '~/components/layout/appMenu';
import { boardHandle, type BoardView } from '~/components/playArea/boardHandle';
import { forcedHover } from '~/components/playArea/forcedHover';
import { useToast } from '~/composables/useToast';
import { createBoardCard, useBattlefieldStore } from '~/features/battlefield';
import { onDeckOpen, useDiscordFetcherStore } from '~/features/discordFetcher';
import { useWidgetRegistry } from '~/features/widgets';
import type { BoardCard } from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';
import { fetchDemoCards } from './demo';
import { gestureBetween } from './gestures';
import { TOUR_STEPS, type TourStepId } from './steps';
import { useTourStore } from './store';

/** How the app looks at one step: each step's state, whole (#110). */
interface World {
  /** The student waits in On-deck. */
  demo: boolean;
  panel: boolean;
  student: boolean;
  sword: 'off' | 'alone' | 'attached';
  details: boolean;
  attaching: boolean;
  /** The card whose hover state shows. */
  hover: 'sword' | 'student' | null;
  menu: boolean;
}

const OFF: World = {
  demo: false,
  panel: false,
  student: false,
  sword: 'off',
  details: false,
  attaching: false,
  hover: null,
  menu: false,
};

const WORLDS: Record<TourStepId, World> = {
  onDeckButton: { ...OFF, demo: true },
  cast: { ...OFF, demo: true, panel: true },
  board: { ...OFF, student: true },
  cardButtons: { ...OFF, student: true, sword: 'alone', hover: 'sword' },
  details: { ...OFF, student: true, sword: 'alone', details: true },
  attach: {
    ...OFF,
    student: true,
    sword: 'alone',
    attaching: true,
    hover: 'student',
  },
  menuButton: { ...OFF, student: true, sword: 'attached' },
  menu: { ...OFF, student: true, sword: 'attached', menu: true },
};

/**
 * Runs the tour (#110). Each step sets the app up as its `World` says, from
 * wherever the last one left it, so Back and Skip work from any step. It
 * leaves no trace: the demo cards are never logged, saved or undoable,
 * On-deck goes back to what it showed, and the view slides back.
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
  /** The demo cards' IDs while they're on the board, for pointing at them. */
  const studentId = shallowRef<string | null>(null);
  const swordId = shallowRef<string | null>(null);

  let student: BoardCard | null = null;
  let sword: ScryfallCard | null = null;
  /** Where the sword was cast, to put it back there when it comes off. */
  let swordAt: { x: number; y: number } | null = null;
  let onDeckWasOpen = false;
  let startView: BoardView | null = null;
  /** Every stack the tour kept out of the save, to let go of at the end. */
  const unsaved = new Set<string>();

  /**
   * Fetches the demo cards and opens the first step. Without them, it says
   * so and stops, not counted as seen.
   */
  async function start(): Promise<boolean> {
    try {
      const cards = await fetchDemoCards();
      student = createBoardCard(cards.student);
      sword = cards.sword;
    } catch {
      toast.add({
        title: 'Could not start the tour',
        description: "Couldn't fetch its demo cards from Scryfall.",
        color: 'error',
      });
      tour.stop();
      return false;
    }
    onDeckWasOpen = onDeckOpen.value;
    startView = boardHandle.value?.view() ?? null;
    index.value = 0;
    apply(WORLDS.onDeckButton);
    return true;
  }

  const findCard = (id: string | null) =>
    id
      ? board.stacks
          .flatMap((s) => [s.primary, ...s.attachments])
          .find((c) => c.id === id)
      : undefined;
  const stackOf = (id: string | null) =>
    board.stacks.find((s) => s.primary.id === id);

  function keepOutOfSave(stackId: string) {
    unsaved.add(stackId);
    board.setSaved(stackId, false);
  }

  /**
   * Casts the student as On-deck's Cast does, flight and all, when the
   * panel is up to run it; then On-deck shows what it did before.
   */
  function castStudent() {
    if (!fetcher.demoShown()) fetcher.showDemo(student!);
    const before = new Set(board.stacks.map((s) => s.id));
    const command = registry.allCommands.find((c) => c.id === 'onDeck.cast');
    board.offTheRecord(() =>
      command ? command.execute() : fetcher.castToBoard(),
    );
    const stack = board.stacks.find((s) => !before.has(s.id));
    if (!stack) return;
    studentId.value = stack.primary.id;
    keepOutOfSave(stack.id);
  }

  function removeCard(id: string | null) {
    const card = findCard(id);
    if (card) board.offTheRecord(() => board.removeCard(card));
  }

  /** Casts the sword without a word, as if it were already in play. */
  function castSword() {
    const stack = board.offTheRecord(() => board.castCard(sword!, 'cast'));
    swordId.value = stack.primary.id;
    swordAt = { ...stack.position };
    keepOutOfSave(stack.id);
  }

  function swordState(): World['sword'] {
    const card = findCard(swordId.value);
    if (!card) return 'off';
    return card.stack?.primary === card ? 'alone' : 'attached';
  }

  function setSword(want: World['sword']) {
    let now = swordState();
    if (now === want) return;
    if (want === 'off') {
      removeCard(swordId.value);
      swordId.value = null;
      return;
    }
    if (now === 'off') {
      castSword();
      now = 'alone';
    }
    if (want === 'attached' && now === 'alone') {
      const card = findCard(swordId.value)!;
      const target = stackOf(studentId.value)!;
      board.startAttaching(card);
      board.offTheRecord(() => board.finishAttaching(target));
    } else if (want === 'alone' && now === 'attached') {
      board.offTheRecord(() => board.detach(findCard(swordId.value)!));
      const stack = stackOf(swordId.value)!;
      if (swordAt) board.setStackPosition(stack, { ...swordAt });
      keepOutOfSave(stack.id);
    }
  }

  function apply(w: World) {
    appMenu.value?.close();
    boardHandle.value?.closeDetails();
    board.cancelAttaching();
    forcedHover.value = null;

    // The student first on, last off: the sword goes on it.
    if (w.student && !findCard(studentId.value)) castStudent();
    setSword(w.sword);
    if (!w.student && studentId.value) {
      removeCard(studentId.value);
      studentId.value = null;
    }

    if (w.demo && !fetcher.demoShown()) fetcher.showDemo(student!);
    else if (!w.demo) fetcher.endDemo();
    onDeckOpen.value = w.panel;

    const swordCard = findCard(swordId.value);
    if (w.attaching && swordCard) board.startAttaching(swordCard);
    if (w.details && swordCard) boardHandle.value?.showDetails(swordCard);
    if (w.hover)
      forcedHover.value =
        (w.hover === 'sword' ? swordId.value : studentId.value) ?? null;
    if (w.menu) appMenu.value?.open();
  }

  function next() {
    if (!step.value) return;
    if (index.value === TOUR_STEPS.length - 1) return finish();
    index.value++;
    apply(WORLDS[step.value!]);
  }

  function back() {
    if (!step.value || index.value === 0) return;
    index.value--;
    apply(WORLDS[step.value!]);
  }

  /** Ends the tour, finished or skipped, and puts everything back. */
  function finish() {
    if (index.value < 0) return;
    index.value = -1;
    apply(OFF);
    onDeckOpen.value = onDeckWasOpen;
    for (const id of unsaved) board.setSaved(id, true);
    unsaved.clear();
    const handle = boardHandle.value;
    if (handle && startView && gestureBetween(startView, handle.view()))
      handle.glideTo(startView);
    tour.markSeen();
  }

  return { index, step, studentId, swordId, start, next, back, finish };
}
