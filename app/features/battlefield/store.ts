import {
  isBattle,
  showsImage,
  spellHalf,
  type CardAspect,
} from '~/features/battlefield/cardFaces';
import { useLocalStorage } from '~/composables/useLocalStorage';
import { defineStore } from 'pinia';
import {
  computed,
  reactive,
  ref,
  shallowRef,
  toRaw,
  toValue,
  watch,
} from 'vue';
import { isCounter, isSigned, type ModifierKey } from '~/types/MtgConcepts';
import type {
  Battlefield,
  BoardCard,
  BoardCardStack,
  PtValue,
} from '~/types/PlayArea';
import type { ScryfallCard } from '~/types/Scryfall';
import { randomUUID } from '~/utils/randomUUID';
import type { ElementSize, Position } from '@vueuse/core';
import { useEventLogStore, type EventEntry } from '~/features/eventLog';
import {
  cardData,
  copyBoardCard,
  createBoardCard,
  isToken,
  isTokenPrinting,
  readSavedCard,
  setPrintedCounters,
} from './boardCard';
import { findMeldPartner } from './meld';
import { hasAdventure, onBattlefield } from './presence';
import { startingPt, stepPt } from './customPt';
import {
  arrangeInGrid,
  arrangeToFit,
  arrangeRow,
  rowBand,
  stackReach,
} from './arrange';
import {
  BOARD_SIZE,
  findFreeSpot,
  keepOnBoard,
  stepOnBoard,
  type Rect,
} from './placement';
import { useSettingsStore } from '~/stores/settings';
import {
  captureLayout,
  restoreLayout,
  sameLayout,
  UNDO_LIMIT,
  type BoardLayout,
} from './undo';

/** One undoable action (#215): the board before it, and what it logged. */
interface UndoStep {
  layout: BoardLayout;
  entries: EventEntry[];
}

/** How much of a card `copyCard` copies. */
export type CopyMode = 'card' | 'counters' | 'stack';

/** Whether a card being placed goes on a stack as an attachment or under. */
export type AttachMode = 'attach' | 'under';

/** How far below its old stack a taken-out under lands, in board pixels. */
const UNDER_TAKE_OUT_OFFSET = 240;

/** How far a copy sits from its source, in board pixels. */
const COPY_OFFSET = 80;

const STORAGE_KEY = 'mtg-harmony_battlefield';
/** Bump when the saved shape changes (#154). */
const SAVE_VERSION = 1;

const isPosition = (v: unknown): v is Position =>
  !!v &&
  typeof v === 'object' &&
  Number.isFinite((v as Position).x) &&
  Number.isFinite((v as Position).y);

/**
 * A stack from saved data with its cards checked, or null if it isn't one
 * this version can show (#154). A malformed attachment or under is dropped
 * and the stack kept; a malformed primary drops the stack.
 */
function readSavedStack(value: unknown): BoardCardStack | null {
  if (!value || typeof value !== 'object') return null;
  const stack = value as BoardCardStack;
  if (
    typeof stack.id !== 'string' ||
    !isPosition(stack.position) ||
    !(stack.attachments instanceof Set) ||
    !(stack.unders instanceof Set) ||
    !readSavedCard(stack.primary)
  )
    return null;
  stack.primary.stack = stack;
  for (const set of [stack.attachments, stack.unders])
    for (const card of [...set]) {
      if (readSavedCard(card)) card.stack = stack;
      else {
        console.warn('Dropping a saved card this version can’t read.', card);
        set.delete(card);
      }
    }
  return stack;
}

/**
 * A lone untapped card's stack, actions column included, in board pixels.
 * Used for a stack the board hasn't measured yet.
 */
const NEW_STACK_SIZE: ElementSize = { width: 210, height: 250 };
/** Space between arranged stacks, in board pixels (#223). */
const ARRANGE_GAP = 16;

/**
 * The action buttons' column left of a stack's card, in board pixels. Mirrors
 * `--actions-total-width` (1.8em) in BoardCardStack.vue. Placement doesn't
 * count it when checking how much of a new card shows.
 */
const STACK_ACTIONS_WIDTH = 29;

/** The snap size turning snapping on uses when it has had none. Off by default. */
const DEFAULT_SNAP_SCALE = 10;

/** Fresh default state. A factory, so no store shares (and mutates) it. */
function createDefaults(): Battlefield {
  return {
    stacks: [],
    zOrder: [],
    center: { x: 0, y: 0 },
    snapScale: 0,
  };
}

export const useBattlefieldStore = defineStore('battlefield', () => {
  const defaults = createDefaults();
  const log = useEventLogStore();

  const stacks = ref<BoardCardStack[]>(defaults.stacks);

  // MRU order of the stacks for display purposes.
  const zOrder = ref<string[]>(defaults.zOrder);

  function bringToFront(stack: BoardCardStack) {
    const idx = zOrder.value.indexOf(stack.id);

    if (idx !== -1) {
      if (idx === zOrder.value.length - 1) return; // Already front.
      zOrder.value.splice(idx, 1);
    }

    zOrder.value.push(stack.id);
  }

  function reconcileZOrder() {
    const validIds = new Set(stacks.value.map((s) => s.id));

    // Drop ids for stacks that no longer exist.
    if (zOrder.value.some((id) => !validIds.has(id))) {
      zOrder.value = zOrder.value.filter((id) => validIds.has(id));
    }

    // Append any stacks missing from the order.
    for (const stack of stacks.value) {
      if (!zOrder.value.includes(stack.id)) {
        zOrder.value.push(stack.id);
      }
    }
  }

  const orderedStacks = computed(() => {
    const orderIndex = new Map(zOrder.value.map((id, i) => [id, i]));

    // .sort() on a copy. Never touches stacks.value itself.
    return [...stacks.value].sort(
      (a, b) => (orderIndex.get(a.id) ?? -1) - (orderIndex.get(b.id) ?? -1),
    );
  });

  /**
   * Each stack's place in the z-order, for its CSS z-index. The board renders
   * stacks in a stable order and stacks them with this instead of moving their
   * elements: moving an element mid-click makes the browser drop the click.
   */
  const stackZIndex = computed(
    () => new Map(zOrder.value.map((id, i) => [id, i])),
  );

  const center = ref<Position>(defaults.center);
  function setCenter(value: Position) {
    center.value = value;
  }

  // The view, transform and stack sizes are set by the board many times a
  // second and only read when something is placed, so they aren't reactive.

  /** What the board shows, in board pixels. Not saved. */
  let view: Rect | null = null;
  function setView(value: Rect) {
    view = value;
  }

  /** The board's pan (screen px) and zoom. Not saved. */
  let transform: (Position & { scale: number }) | null = null;
  function setTransform(value: Position & { scale: number }) {
    transform = value;
  }
  /** The board's zoom, 1 before the board reports it. */
  function boardScale(): number {
    return transform?.scale ?? 1;
  }

  /** The board point under a screen point, or null before the board is up. */
  function boardPointFromScreen(point: Position): Position | null {
    const t = transform;
    if (!t) return null;
    return { x: (point.x - t.x) / t.scale, y: (point.y - t.y) / t.scale };
  }

  /** Each stack's rendered size, reported by the board. Not saved. */
  const stackSizes = new Map<string, ElementSize>();
  function setStackSize(id: string, size: ElementSize) {
    stackSizes.set(id, size);
  }
  function forgetStackSize(id: string) {
    stackSizes.delete(id);
  }
  function stackSize(stack: BoardCardStack): ElementSize {
    return stackSizes.get(stack.id) ?? NEW_STACK_SIZE;
  }

  /**
   * Where a new stack goes: a free spot in view, spiralling out from the
   * middle (`findFreeSpot`). Before the board reports a view, the saved
   * center.
   */
  function newStackPosition(card?: BoardCard): Position {
    const shown = view;
    if (!shown) return { ...center.value };

    const occupied = stacks.value.map((s) => ({
      ...s.position,
      ...stackSize(s),
    }));
    // With arranging on, only the card's row of the view (#223).
    const area =
      card && useSettingsStore().arrangeNewCards
        ? rowBand(
            arrangeRow(card),
            shown,
            NEW_STACK_SIZE.height + ARRANGE_GAP * 2,
          )
        : shown;
    return findFreeSpot(area, occupied, NEW_STACK_SIZE, STACK_ACTIONS_WIDTH);
  }

  /**
   * Lays every stack out in rows (#223): creatures, then everything else,
   * then lands, in the middle of the board, shaped to fill the view once
   * zoomed to fit. Where the view is and its zoom don't matter, only its
   * shape. Each stack's position changes once.
   */
  function arrangeStacks() {
    const aspect = view && view.height > 0 ? view.width / view.height : 16 / 9;
    const at = arrangeToFit(
      stacks.value.map((s) => ({
        id: s.id,
        row: arrangeRow(s.primary),
        size: stackSize(s),
        position: s.position,
        reach: stackReach(s),
      })),
      { x: BOARD_SIZE.width / 2, y: BOARD_SIZE.height / 2 },
      aspect,
      ARRANGE_GAP,
    );
    for (const stack of stacks.value) {
      const p = at.get(stack.id);
      if (!p) continue;
      const { width, height } = stackSize(stack);
      stack.position = {
        x: Math.min(Math.max(p.x, 0), BOARD_SIZE.width - width),
        y: Math.min(Math.max(p.y, 0), BOARD_SIZE.height - height),
      };
    }
  }

  /**
   * Tidies stacks into a row or a roughly square grid from their top-left
   * corner (#222), moved as a whole to stay on the board.
   */
  function arrangeInLine(
    targets: readonly BoardCardStack[],
    shape: 'row' | 'grid',
  ) {
    if (!targets.length) return;
    const items = targets.map((s) => ({
      id: s.id,
      size: stackSize(s),
      position: s.position,
      reach: stackReach(s),
    }));
    const origin = {
      x: Math.min(...items.map((i) => i.position.x)),
      y: Math.min(...items.map((i) => i.position.y)),
    };
    const columns =
      shape === 'row' ? items.length : Math.ceil(Math.sqrt(items.length));
    const at = arrangeInGrid(items, origin, columns, ARRANGE_GAP);
    // How far the layout runs past the board's right and bottom edges.
    let overX = 0;
    let overY = 0;
    for (const { id, size } of items) {
      const p = at.get(id)!;
      overX = Math.max(overX, p.x + size.width - BOARD_SIZE.width);
      overY = Math.max(overY, p.y + size.height - BOARD_SIZE.height);
    }
    for (const stack of targets) {
      const p = at.get(stack.id)!;
      setStackPosition(stack, {
        x: Math.max(p.x - overX, 0),
        y: Math.max(p.y - overY, 0),
      });
    }
  }

  /** Brings stacks to the front, keeping their order among themselves. */
  function bringAllToFront(targets: readonly BoardCardStack[]) {
    const chosen = new Set(targets.map((s) => s.id));
    for (const stack of orderedStacks.value)
      if (chosen.has(stack.id)) bringToFront(stack);
  }

  const snapScale = ref<number>(defaults.snapScale);
  // The size to go back to when snapping is turned on again. Only read by
  // the toggle, and not saved: after a reload it's the default.
  let lastSnapScale = 0;

  /** Turns grid snapping off, or back on at the size it had (#218). */
  function toggleSnapping() {
    if (snapScale.value) {
      lastSnapScale = snapScale.value;
      snapScale.value = 0;
    } else {
      snapScale.value = lastSnapScale || DEFAULT_SNAP_SCALE;
    }
  }

  /** Puts a card in a new stack, kept whole on the board (#340). */
  function addStackByCard(card: BoardCard, position = center.value) {
    const newStack: BoardCardStack = {
      id: randomUUID(),
      primary: card,
      attachments: new Set<BoardCard>(),
      unders: new Set<BoardCard>(),
      position: keepOnBoard(position, NEW_STACK_SIZE),
    };

    card.stack = newStack;

    stacks.value.push(newStack);
    zOrder.value.push(newStack.id);

    return newStack;
  }

  /**
   * Puts a new instance of a Scryfall card on the board in its own stack and
   * logs it: `cast` from On-deck, `added` through Add Card. With `at` (a
   * board point, say where it was dropped, #79) the card is centered there;
   * otherwise it goes in a free spot in view (#78).
   */
  function castCard(
    scryfallCard: ScryfallCard,
    how: 'cast' | 'added' = 'cast',
    at?: Position,
    aspect?: CardAspect,
  ) {
    const position = at
      ? {
          x:
            at.x -
            STACK_ACTIONS_WIDTH -
            (NEW_STACK_SIZE.width - STACK_ACTIONS_WIDTH) / 2,
          y: at.y - NEW_STACK_SIZE.height / 2,
        }
      : undefined;
    const card = createBoardCard(scryfallCard);
    // A cast is a copy, so a token for good. Add Card mirrors physical cards,
    // but for its tokens (#269).
    if (how === 'cast') card.alwaysToken = true;
    else if (!isTokenPrinting(card.scryfallInfo)) card.physical = true;
    // On its back or turned, as cast from On-deck (#266).
    if (aspect?.flipped) card.flipped = true;
    if (aspect?.turned) card.turned = true;
    // On its back, it enters with the back's loyalty or defense (#272).
    if (aspect?.flipped) setPrintedCounters(card);
    // An Adventure cast goes on its adventure (#270, #271).
    const half = aspect && spellHalf(card.scryfallInfo, aspect);
    if (half?.adventure) card.presence = 'adventure';
    const stack = addStackByCard(card, position ?? newStackPosition(card));
    if (how === 'cast')
      log.record('cast', {
        card: stack.primary,
        ...(half && { half: half.name }),
      });
    else log.record(how, { card: stack.primary });
    // A Room cast to the board asks which door opens (#145). The store's
    // reactive copy, so the choice shows on the board.
    if (stack.primary.lockedDoors)
      doorChoice.value = stacks.value.at(-1)!.primary;
    return stack;
  }

  /**
   * Puts a token `source` makes on the board, in its own stack in a free spot
   * in view, and logs which card made it (#203).
   */
  function createToken(source: BoardCard, token: ScryfallCard) {
    const card = createBoardCard(token);
    card.alwaysToken = true;
    const stack = addStackByCard(card, newStackPosition(card));
    log.record('tokenCreated', { card: stack.primary, source });
    return stack;
  }

  /** Takes a card off the board and logs it. Its stack-mates stay. */
  function removeCard(card: BoardCard) {
    log.record('removed', { card });
    return removeCardFromStack(card);
  }

  /** Removes each card, logged as one group (#221). */
  function removeCards(cards: readonly BoardCard[]) {
    log.group(() => {
      for (const card of cards) removeCard(card);
    });
  }

  /** Empties the board and logs it. Grid snapping and the view stay (#340). */
  function clearBoard() {
    log.record('boardCleared', {});
    clearStacks();
    cancelAttaching();
    doorChoice.value = null;
  }

  /**
   * Puts a copy on the board in its own stack, offset from the source and in
   * front. `card` copies the card fresh, `counters` with its own state, and
   * `stack` the card's whole stack (primary, attachments and unders, each with
   * its state). Every copied card gets a new ID.
   */
  function copyCard(card: BoardCard, mode: CopyMode) {
    const source = card.stack;
    const whole = mode === 'stack' && source;
    const origin = source?.position ?? center.value;
    const primary = copyBoardCard(
      whole ? source.primary : card,
      mode !== 'card',
    );
    const copy: BoardCardStack = {
      id: randomUUID(),
      primary,
      attachments: new Set<BoardCard>(),
      unders: new Set<BoardCard>(),
      position: stepOnBoard(
        origin,
        { x: COPY_OFFSET, y: COPY_OFFSET },
        whole ? stackSize(source) : NEW_STACK_SIZE,
      ),
    };
    primary.stack = copy;

    if (whole) {
      for (const [from, to] of [
        [source.attachments, copy.attachments],
        [source.unders, copy.unders],
      ] as const) {
        for (const c of from) {
          const cardCopy = copyBoardCard(c, true);
          cardCopy.stack = copy;
          to.add(cardCopy);
        }
      }
    }

    // Add it only once complete, and return the store's reactive copy.
    stacks.value.push(copy);
    zOrder.value.push(copy.id);
    log.record('copied', { card: primary, source: card, mode });
    return stacks.value.at(-1)!;
  }

  /** Splits every stack so each card is a stack of its own (#222). */
  function explodeAll(targets: readonly BoardCardStack[]) {
    for (const stack of targets) explodeStack(stack);
  }

  /** Copies each card, logged as one group (#221). */
  function copyCards(cards: readonly BoardCard[], mode: CopyMode) {
    return log.group(() => cards.map((card) => copyCard(card, mode)));
  }

  /** Every card on the board: primaries, attachments and unders. */
  function* allCards() {
    for (const stack of stacks.value) {
      yield stack.primary;
      yield* stack.attachments;
      yield* stack.unders;
    }
  }

  /** The other half `card` melds with, if it's on the board (#143). */
  function meldPartner(card: BoardCard) {
    return findMeldPartner(card, allCards());
  }

  /** Puts `next` in `old`'s place in its stack: primary, attachment or under. */
  function replaceInStack(old: BoardCard, next: BoardCard) {
    const stack = old.stack!;
    // Either may be the store's reactive copy or the raw card.
    if (toRaw(stack.primary) === toRaw(old)) stack.primary = next;
    else
      for (const set of [stack.attachments, stack.unders])
        if (set.delete(old)) set.add(next);
    next.stack = stack;
    old.stack = undefined;
  }

  /**
   * Melds `card` and its other half into `result` (#143), which takes
   * `card`'s place in its stack. The other half leaves the board as if
   * removed. The melded card keeps both halves, as they were, so `unmeld` can
   * put them back. Returns the melded card, or null when either half has left
   * the board (say, while `result` was being fetched).
   */
  function meld(card: BoardCard, result: ScryfallCard) {
    if (!card.stack || !stacks.value.includes(card.stack)) return null;
    const partner = meldPartner(card);
    // Tokens can't meld (#269).
    if (!partner || isToken(card) || isToken(partner)) return null;

    // First, so a half attached to the other has a stack of its own.
    removeCardFromStack(partner);
    const melded = createBoardCard(result);
    melded.physical = true;
    replaceInStack(card, melded);
    partner.stack = undefined;
    melded.meldedFrom = [card, partner];

    log.record('melded', { card: melded, source: card, target: partner });
    return melded;
  }

  /**
   * Splits a card melded on the board back into its halves (#143): the first
   * takes its place, the second a stack of its own beside it. Each comes back
   * as it was when melded. Returns the halves, or null for a card that wasn't
   * melded here.
   */
  function unmeld(card: BoardCard) {
    const halves = card.meldedFrom;
    const stack = card.stack;
    if (!halves || !stack) return null;
    const [first, second] = halves;

    replaceInStack(card, first);
    card.meldedFrom = undefined;
    addStackByCard(
      second,
      stepOnBoard(
        stack.position,
        { x: stackSize(stack).width, y: 0 },
        NEW_STACK_SIZE,
      ),
    );

    log.record('unmelded', { card, source: first, target: second });
    return halves;
  }

  function removeStack(stack: BoardCardStack) {
    if (!stacks.value.includes(stack)) return false;

    stacks.value = stacks.value.filter((f) => f !== stack);

    const idx = zOrder.value.indexOf(stack.id);
    if (idx !== -1) zOrder.value.splice(idx, 1);

    return true;
  }

  function cardIsInStack(card: BoardCard, stack: BoardCardStack) {
    if (stack.primary === card) return true;

    if (stack.attachments.has(card)) return true;

    if (stack.unders.has(card)) return true;

    return false;
  }

  function getStackByCard(card: BoardCard) {
    return (
      card.stack || stacks.value.find((stack) => cardIsInStack(card, stack))
    );
  }

  function removeCardFromStack(card: BoardCard) {
    const stack = getStackByCard(card);

    if (!stack) return false;

    if (!stacks.value.includes(stack)) return false;

    if (stack.attachments.has(card)) {
      stack.attachments.delete(card);

      return true;
    }

    if (stack.unders.has(card)) {
      stack.unders.delete(card);

      return true;
    }

    if (stack.primary === card) {
      const newStacks = explodeStack(stack);
      removeStack(newStacks.primaryStack);
      return [...newStacks.attachmentStacks, ...newStacks.underStacks];
    }

    throw new Error('Unknown removal operation.');
  }

  function explodeStack(stack: BoardCardStack) {
    const newStacks: {
      primaryStack: BoardCardStack;
      attachmentStacks: BoardCardStack[];
      underStacks: BoardCardStack[];
    } = {
      primaryStack: stack,
      attachmentStacks: [],
      underStacks: [],
    };

    const xSpacing = 200;
    const ySpacing = 240;
    // Rows go below the stack, or above it where they'd run off the board
    // (#340).
    const lowest = stack.unders.size ? 2 : 1;
    const down =
      stack.position.y + lowest * ySpacing + NEW_STACK_SIZE.height <=
      BOARD_SIZE.height;

    /** Moves `cards` into stacks of their own, centered on the stack. */
    const spread = (cards: BoardCard[], row: number) => {
      const width = (cards.length - 1) * xSpacing;
      // The row moves as a whole to fit, so its cards don't pile up.
      const { x } = keepOnBoard(
        { x: stack.position.x - width / 2, y: 0 },
        { ...NEW_STACK_SIZE, width: width + NEW_STACK_SIZE.width },
      );
      const y = stack.position.y + row * ySpacing * (down ? 1 : -1);
      return cards.map((card, i) => {
        removeCardFromStack(card);
        return addStackByCard(card, { x: x + i * xSpacing, y });
      });
    };
    newStacks.attachmentStacks = spread([...stack.attachments], 1);
    newStacks.underStacks = spread([...stack.unders], 2);

    // Its cards land on top, so lift the stack back above them (#126).
    bringToFront(stack);

    return newStacks;
  }

  /** Whether any card on the board is tapped, for Untap all (#235). */
  const anyTapped = computed(() => {
    for (const card of allCards()) if (card.tapped) return true;
    return false;
  });

  /**
   * How many cards Untap all would untap: primaries and attachments. Its
   * toast is for several (#237).
   */
  function untapAllCount() {
    let n = 0;
    for (const stack of stacks.value)
      for (const card of [stack.primary, ...stack.attachments])
        if (card.tapped) n++;
    return n;
  }

  function untapAll() {
    for (let i = 0; i < stacks.value.length; i++) {
      const stack = stacks.value[i];

      if (!stack) continue;

      stack.primary.tapped = false;

      for (const attachment of stack.attachments) {
        attachment.tapped = false;
      }
    }
  }

  /** Moves a stack to a new board position. */
  function setStackPosition(stack: BoardCardStack, position: Position) {
    stack.position = position;
  }

  /** Flips a card between tapped and untapped. */
  function toggleTapped(card: BoardCard) {
    if (onBattlefield(card)) card.tapped = !card.tapped;
  }

  /** Taps every card if any is untapped, else untaps them all (#221). */
  function tapOrUntap(cards: readonly BoardCard[]) {
    // Cards off the battlefield (#270) neither tap nor count.
    const on = cards.filter(onBattlefield);
    const tap = on.some((c) => !c.tapped);
    for (const card of on) card.tapped = tap;
  }

  /**
   * The Room just cast, waiting for the player to say which door opens
   * (#145). The board shows the choice while it's set.
   */
  const doorChoice = shallowRef<BoardCard | null>(null);

  /**
   * The battle just defeated (#272), waiting for the board to offer what
   * happens next: a mirrored Siege is cast transformed, a token stops
   * existing. Cleared once offered.
   */
  const defeatedBattle = shallowRef<BoardCard | null>(null);

  /** Locks or unlocks one of a Room's doors (0 is the first, on the left). */
  function setDoorLocked(card: BoardCard, door: number, locked: boolean) {
    if (!card.lockedDoors) return;
    const others = card.lockedDoors.filter((d) => d !== door);
    card.lockedDoors = locked ? [...others, door].sort() : others;
  }

  /**
   * Settles the door choice for the Room being cast: `unlocked` opens, the
   * rest stay locked. Without a choice, both stay locked.
   */
  function chooseDoors(unlocked: number[] = []) {
    const card = doorChoice.value;
    doorChoice.value = null;
    if (!card?.lockedDoors) return;
    for (const door of [0, 1])
      setDoorLocked(card, door, !unlocked.includes(door));
  }

  /** Flips a card over, between its front and its back. */
  function toggleFlipped(card: BoardCard) {
    card.flipped = !card.flipped;
    followNewFace(card);
  }

  /**
   * After a card turns over: custom P/T and defense take the new face's
   * printed values (#272). Loyalty counters stay, as on a permanent that
   * transforms.
   */
  function followNewFace(card: BoardCard) {
    if (card.customPt) card.customPt = startingPt(card);
    setPrintedCounters(card, true);
  }

  /**
   * Pins a card to whichever of art or text it isn't showing now, so it stays
   * that way when the setting changes (#150).
   */
  function toggleShownAs(card: BoardCard, imagesEnabled: boolean) {
    card.shownAs = showsImage(card, imagesEnabled) ? 'text' : 'art';
  }

  /** Flips every card over if any is face up, else flips them all back. */
  function flipAll(cards: readonly BoardCard[]) {
    const flip = cards.some((c) => !c.flipped);
    for (const card of cards) {
      card.flipped = flip;
      followNewFace(card);
    }
  }

  /**
   * Pins each card to text if any shows art, else to art (#222): the
   * selection's own art-or-text, as one choice.
   */
  function showAllAs(cards: readonly BoardCard[], imagesEnabled: boolean) {
    const shownAs = cards.some((c) => showsImage(c, imagesEnabled))
      ? 'text'
      : 'art';
    for (const card of cards) card.shownAs = shownAs;
  }

  /** Lets every card on the board follow the art-or-text setting again. */
  function clearShownAs() {
    for (const card of allCards()) card.shownAs = undefined;
  }

  /** Turns a card 180° and back (Kamigawa flip cards). */
  function toggleTurned(card: BoardCard) {
    card.turned = !card.turned;
  }

  /** Sets the number shown on a card's face (0 hides it). */
  function setFaceNumber(card: BoardCard, value: number) {
    card.faceNumber = value;
  }

  /**
   * Sends an adventure card on its adventure (#270): off the battlefield, so
   * it loses its tapped state, counters and custom P/T, and its attachments
   * and unders go to stacks of their own. Not logged: it's a correction, as
   * a card on an adventure was cast as its Adventure, not from the board.
   */
  function sendOnAdventure(card: BoardCard) {
    if (!hasAdventure(card.scryfallInfo) || !onBattlefield(card)) return;
    if (card.stack && toRaw(card.stack.primary) !== toRaw(card)) detach(card);
    else if (card.stack) explodeStack(card.stack);
    card.tapped = false;
    card.modifiers = new Map();
    card.customPt = undefined;
    card.presence = 'adventure';
  }

  /** Casts a card on an adventure as its creature (#270), logged as a cast. */
  function castCreature(card: BoardCard) {
    if (onBattlefield(card)) return;
    card.presence = undefined;
    log.record('cast', { card });
  }

  /**
   * Marks a card as a mirrored physical card, or as a token (#269). Cards the
   * app made as tokens stay tokens. Not logged, like tapping.
   */
  function setPhysical(card: BoardCard, physical: boolean) {
    if (card.alwaysToken) return;
    card.physical = physical || undefined;
  }

  /**
   * Turns custom P/T on, at the card's printed power and toughness (1/1
   * without them), or off.
   */
  function toggleCustomPt(card: BoardCard) {
    if (!onBattlefield(card)) return;
    card.customPt = card.customPt ? undefined : startingPt(card);
  }

  /**
   * Moves a card's custom power, toughness or both by `delta`. X and * stay
   * as they are, and a card without custom P/T is left alone.
   */
  function stepCustomPt(
    card: BoardCard,
    part: 'power' | 'toughness' | 'both',
    delta: number,
  ) {
    const pt = card.customPt;
    if (!pt) return;
    card.customPt = {
      power: part === 'toughness' ? pt.power : stepPt(pt.power, delta),
      toughness: part === 'power' ? pt.toughness : stepPt(pt.toughness, delta),
    };
  }

  /** Sets a card's custom power or toughness. */
  function setCustomPt(
    card: BoardCard,
    part: 'power' | 'toughness',
    value: PtValue,
  ) {
    if (card.customPt) card.customPt = { ...card.customPt, [part]: value };
  }

  /**
   * Shows `card` as another printing of itself (#114): its Scryfall data,
   * image and link change; its ID, stack and state stay. Not logged, like
   * tapping. The log reuses a card's first snapshot for all its entries
   * (#286), so later ones about it still show the art it was first logged
   * with.
   */
  function swapPrinting(card: BoardCard, printing: ScryfallCard) {
    // Name, image and link all come from it, so nothing else to update.
    card.scryfallInfo = cardData(printing);
  }

  /**
   * Sets how many of a counter or keyword a card has; 0 removes it. The P/T
   * counters' count is signed, negative for -1/-1 counters (#263); any other
   * count below 1 removes it.
   */
  function setModifierCount(card: BoardCard, key: ModifierKey, count: number) {
    if (!onBattlefield(card)) return;
    // A battle whose last defense counter goes is defeated (#272).
    if (
      key === 'defense' &&
      count <= 0 &&
      (card.modifiers.get(key) ?? 0) > 0 &&
      isBattle(card)
    )
      defeatedBattle.value = card;
    if (count > 0 || (isSigned(key) && count < 0))
      card.modifiers.set(key, count);
    else card.modifiers.delete(key);
  }

  /** Removes every counter and granted keyword from a card. */
  function clearModifiers(card: BoardCard) {
    card.modifiers = new Map();
  }

  /**
   * Changes each card's count of `key` by `delta` (#221): adds to what's
   * there rather than setting it, and stops at zero. P/T counters go on past
   * it, so adding -1/-1 counters cancels +1/+1 counters first (#263).
   */
  function changeModifier(
    cards: readonly BoardCard[],
    key: ModifierKey,
    delta: number,
  ) {
    for (const card of cards)
      setModifierCount(card, key, (card.modifiers.get(key) ?? 0) + delta);
  }

  function clearModifiersOf(cards: readonly BoardCard[]) {
    for (const card of cards) clearModifiers(card);
  }

  /**
   * One more of every counter each card already has (#222): another -1/-1
   * counter for a card with -1/-1 counters (#263).
   */
  function proliferate(cards: readonly BoardCard[]) {
    for (const card of cards)
      for (const [key, count] of card.modifiers)
        if (isCounter(key)) card.modifiers.set(key, count + Math.sign(count));
  }

  const cardToAttach = ref<BoardCard | null>(null);
  /** More cards placed with `cardToAttach`, from the selection (#222). */
  const moreToAttach = shallowRef<readonly BoardCard[]>([]);
  /** Whether the card being placed goes on as an attachment or under. */
  const attachMode = ref<AttachMode>('attach');

  /** Starts placing `card` on a stack: attached to it, or under it. */
  function startAttaching(card: BoardCard, mode: AttachMode = 'attach') {
    if (!onBattlefield(card)) return;
    cardToAttach.value = card;
    moreToAttach.value = [];
    attachMode.value = mode;
  }

  /** Starts placing several cards on one stack at once (#222). */
  function startAttachingAll(
    cards: readonly BoardCard[],
    mode: AttachMode = 'attach',
  ) {
    const [first, ...rest] = cards.filter(onBattlefield);
    if (!first) return;
    startAttaching(first, mode);
    moreToAttach.value = rest;
  }

  function cancelAttaching() {
    cardToAttach.value = null;
    moreToAttach.value = [];
  }

  /** Every card being placed. */
  const cardsToAttach = computed(() =>
    cardToAttach.value ? [cardToAttach.value, ...moreToAttach.value] : [],
  );

  /** The set the card being placed would join on `stack`. */
  function targetSet(stack: BoardCardStack) {
    return attachMode.value === 'under' ? stack.unders : stack.attachments;
  }

  function finishAttaching(stack: BoardCardStack) {
    const sourceCard = toValue(cardToAttach);

    if (!sourceCard) throw new Error('Source card not set.');

    // Nothing goes on a card off the battlefield (#270).
    if (!onBattlefield(stack.primary)) return cancelAttaching();

    if (sourceCard == stack.primary)
      throw new Error('Cannot attach a card to itself.');

    if (targetSet(stack).has(sourceCard))
      throw new Error(
        `Source card already belongs to target stack as ${
          attachMode.value === 'under' ? 'an under' : 'attachment'
        }.`,
      );

    // More cards from the selection skip any that can't go on this stack.
    const more = moreToAttach.value.filter(
      (c) => c !== stack.primary && !targetSet(stack).has(c),
    );
    log.group(() => {
      for (const card of [sourceCard, ...more]) placeOn(card, stack);
    });

    cardToAttach.value = null;
    moreToAttach.value = [];
  }

  function placeOn(card: BoardCard, stack: BoardCardStack) {
    removeCardFromStack(card);

    targetSet(stack).add(card);
    card.stack = stack;

    if (attachMode.value === 'under')
      log.record('putUnder', { card, target: stack.primary });
    else log.record('attached', { card, target: stack.primary });
  }

  /**
   * Whether dragging `source` over `target` may open the radial menu (#108):
   * only a stack of one card, onto another stack.
   */
  function canOfferDragMenu(source: BoardCardStack, target: BoardCardStack) {
    return (
      source !== target &&
      onBattlefield(source.primary) &&
      onBattlefield(target.primary) &&
      source.attachments.size === 0 &&
      source.unders.size === 0
    );
  }

  /** Attaches `card` to `stack` or puts it under, as one action. */
  function dropCardOn(
    card: BoardCard,
    stack: BoardCardStack,
    mode: AttachMode,
  ) {
    startAttaching(card, mode);
    if (isAttaching.value) finishAttaching(stack);
  }

  const isAttaching = computed(() => !!cardToAttach.value);
  /** The ID of the card being attached or put under, if any. */
  const cardToAttachId = computed(() => cardToAttach.value?.id ?? null);
  /** The IDs of every card being placed, for the move animation. */
  const cardsToAttachIds = computed(() => cardsToAttach.value.map((c) => c.id));

  function isValidAttachmentTarget(targetCard: BoardCard) {
    if (!isAttaching.value) return false;

    const stack = targetCard.stack;
    if (!stack || stack.primary !== targetCard) return false;
    if (!onBattlefield(targetCard)) return false;

    if (cardsToAttach.value.includes(targetCard)) return false;

    // Moving between attachments and unders of the same stack is fine.
    if (targetSet(stack).has(cardToAttach.value!)) return false;

    return true;
  }

  /**
   * Takes an attachment or under off its stack into a stack of its own. An
   * under lands just below its old stack (above it at the board's edge); an attachment at the board center.
   */
  function detach(card: BoardCard) {
    const stack = card.stack;
    if (!stack || stack.primary === card) return;

    if (stack.attachments.delete(card)) {
      card.stack = undefined;
      addStackByCard(card);
    } else if (stack.unders.delete(card)) {
      card.stack = undefined;
      addStackByCard(
        card,
        stepOnBoard(
          stack.position,
          { x: 0, y: UNDER_TAKE_OUT_OFFSET },
          NEW_STACK_SIZE,
        ),
      );
    }
    // The detached card lands on top; keep its old stack above it (#126).
    bringToFront(stack);
  }

  // ─── Undo (#215) ──────────────────────────────────────────────────────────
  // Structural actions only: cards arriving, leaving or changing stacks. Each
  // public action that does one is wrapped in `step`, so one user action,
  // bulk ones included, is one step. In memory only: a reload forgets them.

  // Replaced, never changed in place; read for canUndo and canRedo.
  const undoSteps = shallowRef<UndoStep[]>([]);
  const redoSteps = shallowRef<UndoStep[]>([]);
  const canUndo = computed(() => undoSteps.value.length > 0);
  const canRedo = computed(() => redoSteps.value.length > 0);

  /** Whether a step is running, so actions it calls aren't steps of their own. */
  let stepping = false;

  /**
   * Runs `action` as one undoable step: remembers the layout before it and
   * the log entries it records. An action that changed no stack (a meld whose
   * other half had left, say) leaves no step.
   */
  function step<R>(action: () => R): R {
    if (stepping) return action();
    const before = captureLayout(stacks.value, zOrder.value);
    stepping = true;
    let outcome: { result: R; entries: EventEntry[] };
    try {
      outcome = log.capture(action);
    } finally {
      stepping = false;
    }
    if (!sameLayout(before, captureLayout(stacks.value, zOrder.value))) {
      undoSteps.value = [
        ...undoSteps.value.slice(1 - UNDO_LIMIT),
        { layout: before, entries: outcome.entries },
      ];
      redoSteps.value = [];
    }
    return outcome.result;
  }

  /** Wraps a board action so each call is one undoable step. */
  function undoable<A extends unknown[], R>(action: (...args: A) => R) {
    return (...args: A) => step(() => action(...args));
  }

  function applyLayout(layout: BoardLayout) {
    const restored = restoreLayout(
      layout,
      stacks.value,
      zOrder.value,
      (value) => reactive(value) as typeof value,
    );
    stacks.value = restored.stacks;
    zOrder.value = restored.zOrder;
    // Placing cards or choosing a Room's doors can't go on across the jump.
    cancelAttaching();
    const room = doorChoice.value && toRaw(doorChoice.value);
    if (room && ![...allCards()].some((c) => toRaw(c) === room))
      doorChoice.value = null;
  }

  /** Swaps the board for the newest layout in `from`, keeping today's in `to`. */
  function travel(from: typeof undoSteps, to: typeof undoSteps) {
    const last = from.value.at(-1);
    if (!last) return null;
    const now = captureLayout(stacks.value, zOrder.value);
    applyLayout(last.layout);
    from.value = from.value.slice(0, -1);
    to.value = [...to.value, { layout: now, entries: last.entries }];
    return last;
  }

  /** Takes back the last structural action and its log entries. */
  function undo(): boolean {
    const last = travel(undoSteps, redoSteps);
    if (last) log.drop(last.entries);
    return !!last;
  }

  /** Does the last undone action again, logging it again. */
  function redo(): boolean {
    const last = travel(redoSteps, undoSteps);
    if (last) log.restore(last.entries);
    return !!last;
  }

  /**
   * Runs `action` without a trace (#110): whatever it logs is taken back out,
   * and undo and redo stay as they were. For the tour's demo card.
   */
  function offTheRecord<R>(action: () => R): R {
    const undoBefore = undoSteps.value;
    const redoBefore = redoSteps.value;
    const { result, entries } = log.capture(action);
    log.drop(entries);
    undoSteps.value = undoBefore;
    redoSteps.value = redoBefore;
    return result;
  }

  /** Forgets every step, for a new game: undo stays within a game. */
  function clearHistory() {
    undoSteps.value = [];
    redoSteps.value = [];
  }

  function clearStacks() {
    stacks.value = [];
    zOrder.value = [];
  }

  /**
   * Back to a fresh install, for Reset app: no cards, and snapping off. The
   * view stays where it is, so `center`, which follows it, does too.
   */
  function reset() {
    clearStacks();
    cancelAttaching();
    doorChoice.value = null;
    snapScale.value = createDefaults().snapScale;
  }

  /**
   * Stacks left out of saves (#110): the tour's demo card, so a reload
   * mid-tour doesn't keep it. Not reactive: only `save` reads it.
   */
  const unsavedStacks = new Set<string>();

  /** Leaves a stack out of saves, or puts it back in. */
  function setSaved(id: string, saved: boolean) {
    if (saved) unsavedStacks.delete(id);
    else unsavedStacks.add(id);
    save();
  }

  function save() {
    const { save: persist } = useLocalStorage();
    const saved = <T>(list: T[], id: (item: T) => string) =>
      unsavedStacks.size ? list.filter((x) => !unsavedStacks.has(id(x))) : list;
    persist(
      STORAGE_KEY,
      {
        stacks: saved(stacks.value, (s) => s.id),
        zOrder: saved(zOrder.value, (id) => id),
        center: center.value,
        snapScale: snapScale.value,
      },
      SAVE_VERSION,
    );
  }

  function load(): boolean {
    const { load: retrieve } = useLocalStorage();
    const data = retrieve<Partial<Record<keyof Battlefield, unknown>>>(
      STORAGE_KEY,
      SAVE_VERSION,
    );

    if (!data) {
      return false;
    }

    if (Array.isArray(data.stacks)) {
      stacks.value = data.stacks.flatMap((value: unknown) => {
        const stack = readSavedStack(value);
        if (!stack)
          console.warn(
            'Dropping a saved stack this version can’t read.',
            value,
          );
        return stack ? [stack] : [];
      });
    }

    if (Array.isArray(data.zOrder))
      zOrder.value = data.zOrder.filter((id) => typeof id === 'string');

    reconcileZOrder();

    if (isPosition(data.center)) center.value = data.center;

    if (typeof data.snapScale === 'number') snapScale.value = data.snapScale;

    return true;
  }

  load();

  // Only the stacks need a deep watch (cards change in place). The center
  // changes as the board pans, so it mustn't set off that walk.
  watch([stacks, zOrder], save, { deep: true });
  watch([center, snapScale], save);

  return {
    save,
    load,
    reset,

    undo,
    redo,
    offTheRecord,
    setSaved,
    canUndo,
    canRedo,
    clearHistory,

    snapScale,
    arrangeStacks,
    arrangeInLine,
    bringAllToFront,
    toggleSnapping,

    untapAll,
    anyTapped,
    untapAllCount,
    toggleTapped,
    tapOrUntap,
    toggleFlipped,
    flipAll,
    showAllAs,
    clearShownAs,
    toggleShownAs,
    toggleTurned,
    setFaceNumber,
    setPhysical,
    sendOnAdventure: undoable(sendOnAdventure),
    castCreature: undoable(castCreature),
    toggleCustomPt,
    stepCustomPt,
    setCustomPt,
    setModifierCount,
    clearModifiers,
    changeModifier,
    clearModifiersOf,
    proliferate,

    stacks,
    bringToFront,
    setStackPosition,
    orderedStacks,
    stackZIndex,
    castCard: undoable(castCard),
    createToken: undoable(createToken),
    setView,
    setTransform,
    boardPointFromScreen,
    boardScale,
    stackActionsWidth: STACK_ACTIONS_WIDTH,
    setStackSize,
    forgetStackSize,
    stackSize,
    removeCard: undoable(removeCard),
    removeCards: undoable(removeCards),
    clearBoard: undoable(clearBoard),
    copyCard: undoable(copyCard),
    copyCards: undoable(copyCards),
    swapPrinting,
    meldPartner,
    meld: undoable(meld),
    unmeld: undoable(unmeld),
    explodeStack: undoable(explodeStack),
    explodeAll: undoable(explodeAll),

    center,
    setCenter,

    doorChoice,
    chooseDoors,
    defeatedBattle,
    setDoorLocked,

    startAttaching,
    startAttachingAll,
    cancelAttaching,
    finishAttaching: undoable(finishAttaching),
    isAttaching,
    cardToAttachId,
    cardsToAttachIds,
    attachMode,
    isValidAttachmentTarget,
    canOfferDragMenu,
    dropCardOn: undoable(dropCardOn),
    detach: undoable(detach),
  };
});
