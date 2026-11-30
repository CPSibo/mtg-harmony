<template>
  <!-- In a modal dialog's layer while one is open: the rest of the page is
       inert then, the overlay included, wherever it shows. -->
  <Teleport :to="topModalLayer ?? 'body'">
    <!-- A manual popover: the top layer, above On-deck, the menu and the
         details window, which it is shown again after. It covers the app, so
         the tour can't be left half done by a stray press; on the board step
         presses go through it, to try panning and zooming. -->
    <div
      ref="root"
      popover="manual"
      class="tour"
      :class="{ 'pass-through': step === 'board', busy: session.busy.value }"
    >
      <svg
        v-if="step && step !== 'board'"
        class="fixed inset-0 size-full"
        aria-hidden="true"
      >
        <defs>
          <mask :id="maskId">
            <rect
              width="100%"
              height="100%"
              fill="white"
            />
            <rect
              v-for="(hole, i) in holes"
              :key="i"
              :x="hole.left"
              :y="hole.top"
              :width="hole.right - hole.left"
              :height="hole.bottom - hole.top"
              rx="8"
              fill="black"
            />
          </mask>
        </defs>
        <rect
          width="100%"
          height="100%"
          class="fill-black/60"
          :mask="`url(#${maskId})`"
        />
        <rect
          v-for="(hole, i) in holes"
          :key="i"
          :x="hole.left"
          :y="hole.top"
          :width="hole.right - hole.left"
          :height="hole.bottom - hole.top"
          rx="8"
          class="tour-ring"
          :class="{ primary: hole.primary }"
        />
      </svg>

      <!-- The highlighted control does what Next does: pressing it moves on,
           as pressing it in the app would. -->
      <div
        v-for="(hole, i) in primaryHoles"
        :key="i"
        class="press-target"
        aria-hidden="true"
        :style="{
          left: `${hole.left}px`,
          top: `${hole.top}px`,
          width: `${hole.right - hole.left}px`,
          height: `${hole.bottom - hole.top}px`,
        }"
        @click="session.next()"
      />

      <div
        v-if="step"
        ref="bubble"
        role="dialog"
        aria-modal="true"
        aria-label="Tour"
        :aria-describedby="textId"
        class="tour-bubble"
        :style="bubbleStyle"
      >
        <p
          :id="textId"
          aria-live="polite"
        >
          {{ text }}
        </p>
        <ul
          v-if="step === 'board'"
          class="flex gap-2 text-sm"
          aria-label="Tried"
        >
          <li
            v-for="gesture in GESTURES"
            :key="gesture"
            class="gesture"
            :class="{ done: tried[gesture] }"
          >
            <span
              aria-hidden="true"
              class="size-4"
              :class="
                tried[gesture] ? 'i-lucide-check' : 'i-lucide-circle-dashed'
              "
            />
            {{ gesture === 'pan' ? 'Pan' : 'Zoom' }}
            <span
              v-if="tried[gesture]"
              class="sr-only"
            >
              done
            </span>
          </li>
        </ul>
        <div class="flex items-center gap-2">
          <span class="text-sm text-muted me-auto">
            {{ session.index.value + 1 }} / {{ TOUR_STEPS.length }}
          </span>
          <AppButton
            color="neutral"
            variant="ghost"
            size="sm"
            @click="session.finish()"
          >
            Skip
          </AppButton>
          <AppButton
            v-if="session.index.value > 0"
            color="neutral"
            variant="subtle"
            size="sm"
            @click="session.back()"
          >
            Back
          </AppButton>
          <AppButton
            ref="nextButton"
            size="sm"
            @click="session.next()"
          >
            {{ last ? 'Done' : 'Next' }}
          </AppButton>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useEventListener, useRafFn } from '@vueuse/core';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowReactive,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue';
import { appMenu } from '~/components/layout/appMenu';
import { boardHandle, type BoardView } from '~/components/playArea/boardHandle';
import AppButton from '~/components/shared/AppButton.vue';
import { topModalLayer } from '~/components/shared/dialogLayers';
import { useInputModeStore } from '~/stores/inputMode';
import { positionMenu, type Rect, type Side } from '~/utils/positionMenu';
import { gestureBetween } from '../gestures';
import { useTourSession } from '../session';
import { TOUR_STEPS, type TourStepId } from '../steps';

const session = useTourSession();
const step = session.step;
const inputMode = useInputModeStore();

const maskId = useId();
const textId = useId();
const root = useTemplateRef<HTMLElement>('root');
const bubble = useTemplateRef<HTMLElement>('bubble');
const nextButton = useTemplateRef<{ $el: HTMLElement }>('nextButton');

const text = computed(
  () => TOUR_STEPS[session.index.value]?.text(inputMode.isTouch) ?? '',
);
const last = computed(() => session.index.value === TOUR_STEPS.length - 1);

/** Something a step points at; the primary one does the step's thing. */
interface Target {
  el: Element;
  primary: boolean;
}

const one = (selector: string, primary = false) => {
  const el = document.querySelector(selector);
  return el ? [{ el, primary }] : [];
};

const cardEl = (id: string | null) =>
  id ? document.querySelector(`[data-card-id="${CSS.escape(id)}"]`) : null;

/** What each step points at, found afresh: they mount and move. */
function targets(id: TourStepId | null): Target[] {
  switch (id) {
    case 'onDeckButton':
      return one('[data-tour="on-deck-button"]', true);
    case 'cast':
      return [
        ...one('[data-tour="on-deck"] .on-deck-display'),
        ...one('[data-tour="cast-to-board"]', true),
      ];
    case 'cardButtons': {
      const card = cardEl(session.swordId.value);
      const actions = card
        ?.closest('[data-stack-id]')
        ?.querySelector('.stack-actions');
      return card && actions
        ? [card, ...actions.querySelectorAll('button')].map((el) => ({
            el,
            primary: false,
          }))
        : [];
    }
    case 'detailsButton': {
      const button = cardEl(session.swordId.value)
        ?.closest('[data-stack-id]')
        ?.querySelector('.stack-actions [aria-label="Card details"]');
      return button ? [{ el: button, primary: true }] : [];
    }
    case 'details':
      return [
        ...one('[data-tour="counters"]'),
        ...one('[data-tour="attach-to"]', true),
      ];
    case 'attach': {
      const el = cardEl(session.studentId.value);
      return el ? [{ el, primary: true }] : [];
    }
    case 'menuButton':
      return one('[data-tour="menu-button"]', true);
    case 'menu':
      return [...document.querySelectorAll('[role="menu"] [role="menuitem"]')]
        .filter((el) => el.textContent?.trim() === 'Tour')
        .map((el) => ({ el, primary: false }));
    default:
      return [];
  }
}

/** Where the bubble hangs from its step's targets. */
const SIDES: Partial<Record<TourStepId, Side>> = {
  onDeckButton: 'bottom',
  cast: 'right',
  cardButtons: 'top',
  detailsButton: 'top',
  details: 'bottom',
  attach: 'bottom',
  menuButton: 'bottom',
  menu: 'left',
};

/** The space around each target inside its hole. */
const PAD = 6;

interface Hole extends Rect {
  primary: boolean;
}

// Measured every frame, while the panel slides in or the board moves under
// a card; set only when something moved (AGENTS.md, Reactivity).
const holes = shallowRef<Hole[]>([]);
const primaryHoles = computed(() => holes.value.filter((h) => h.primary));
const bubbleStyle = shallowRef<Record<string, string>>({});

const sameHoles = (a: Hole[], b: Hole[]) =>
  a.length === b.length &&
  a.every(
    (r, i) =>
      r.left === b[i]!.left &&
      r.top === b[i]!.top &&
      r.right === b[i]!.right &&
      r.bottom === b[i]!.bottom &&
      r.primary === b[i]!.primary,
  );

function measure() {
  keepMenuOpen();
  watchGestures();
  const found = targets(step.value).map(({ el, primary }) => {
    const box = el.getBoundingClientRect();
    return {
      left: Math.round(box.left - PAD),
      top: Math.round(box.top - PAD),
      right: Math.round(box.right + PAD),
      bottom: Math.round(box.bottom + PAD),
      primary,
    };
  });
  if (!sameHoles(found, holes.value)) holes.value = found;
  placeBubble(found);
}

function placeBubble(rects: Hole[]) {
  const el = bubble.value;
  if (!el) return;
  const viewport = {
    width: document.documentElement.clientWidth,
    height: document.documentElement.clientHeight,
  };
  const anchor = rects.length
    ? {
        left: Math.min(...rects.map((r) => r.left)),
        top: Math.min(...rects.map((r) => r.top)),
        right: Math.max(...rects.map((r) => r.right)),
        bottom: Math.max(...rects.map((r) => r.bottom)),
      }
    : null;
  let style: Record<string, string>;
  // Nothing to point at, or it fills the screen (On-deck on a phone): the
  // bubble sits centered at the bottom, or at the top to keep clear of the
  // control to press.
  if (!anchor || anchor.right - anchor.left > viewport.width * 0.6) {
    const press = rects.find((r) => r.primary);
    const low = press && (press.top + press.bottom) / 2 > viewport.height / 2;
    style = low
      ? { left: '50%', top: '1.5rem', transform: 'translateX(-50%)' }
      : { left: '50%', bottom: '1.5rem', transform: 'translateX(-50%)' };
  } else {
    const placed = positionMenu({
      anchor,
      menu: { width: el.offsetWidth, height: el.offsetHeight },
      viewport,
      side: SIDES[step.value!] ?? 'bottom',
      align: 'center',
      offset: 8,
      padding: 12,
    });
    style = { left: `${placed.x}px`, top: `${placed.y}px` };
  }
  const now = bubbleStyle.value;
  if (
    Object.keys(style).length !== Object.keys(now).length ||
    Object.entries(style).some(([k, v]) => now[k] !== v)
  )
    bubbleStyle.value = style;
}

useRafFn(measure);

const GESTURES = ['pan', 'zoom'] as const;
/** Which gestures the board step has seen tried. */
const tried = shallowReactive({ pan: false, zoom: false });
let lastView: BoardView | null = null;

/** Ticks off a pan or zoom, comparing the view frame to frame. */
function watchGestures() {
  if (step.value !== 'board') {
    lastView = null;
    return;
  }
  const view = boardHandle.value?.view();
  if (!view) return;
  const gesture = lastView && gestureBetween(lastView, view);
  if (gesture) tried[gesture] = true;
  lastView = view;
}

/**
 * A press anywhere outside the menu closes it, our own buttons included (the
 * Popover API's light dismiss): open it again while its step shows.
 */
function keepMenuOpen() {
  const menu = appMenu.value;
  if (step.value !== 'menu' || !menu || menu.isOpen()) return;
  menu.open();
  void nextTick(() => nextTick(raise));
}

/** Shows the overlay again, above anything a step just opened. */
function raise() {
  const el = root.value;
  if (!el?.isConnected) return;
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
}

const twoTicks = async () => {
  await nextTick();
  await nextTick();
};

watch(step, async (now) => {
  // Cards stay still on the board step: a drag on one pans the board.
  document.documentElement.classList.toggle('tour-board-step', now === 'board');
  if (!now) return;
  if (now === 'board') {
    tried.pan = false;
    tried.zoom = false;
  }
  // The menu and the details window open a tick later, in the top layer:
  // go above them.
  await twoTicks();
  raise();
  nextButton.value?.$el.focus({ preventScroll: true });
});

// Moving into or out of a dialog's layer takes the overlay out of the top
// layer: show it again there.
watch(topModalLayer, async () => {
  await twoTicks();
  raise();
  nextButton.value?.$el.focus({ preventScroll: true });
});

onMounted(async () => {
  raise();
  await session.start();
});

// The rest of the app's keys wait: its shortcuts listen on the window.
// Escape skips the tour; Tab, Enter and Space work its buttons as usual.
useEventListener(
  window,
  'keydown',
  (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      session.finish();
    }
    if (!root.value?.contains(e.target as Node)) e.preventDefault();
    e.stopPropagation();
  },
  { capture: true },
);

// The board's card menu would open through the overlay on the board step.
useEventListener(
  window,
  'contextmenu',
  (e: MouseEvent) => {
    if (step.value !== 'board') return;
    e.preventDefault();
    e.stopPropagation();
  },
  { capture: true },
);

// Unmounted mid-tour (Reset app, say): put everything back all the same,
// without a toast of its own.
onBeforeUnmount(() => {
  document.documentElement.classList.remove('tour-board-step');
  if (step.value) session.finish({ quiet: true });
});
</script>

<style scoped>
.tour {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
  overflow: visible;
}

.tour.pass-through {
  pointer-events: none;
}

/* While a move plays out the overlay steps aside, still catching presses. */
.tour > * {
  transition: opacity 150ms;
}

.tour.busy > * {
  opacity: 0;
  pointer-events: none;
}

.tour-bubble {
  position: fixed;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  width: min(20rem, calc(100vw - 1.5rem));
  padding: 1rem;
  border-radius: 0.5rem;
  background: var(--ui-bg-elevated);
  box-shadow:
    0 0 0 1px var(--ui-border-accented),
    0 10px 30px rgb(0 0 0 / 0.5);
  pointer-events: auto;
}

.tour-ring {
  fill: none;
  stroke: var(--ui-primary);
  stroke-width: 2px;
}

.tour-ring.primary {
  stroke-width: 3px;
  animation: pulse 1.4s ease-in-out infinite;
}

@keyframes pulse {
  50% {
    stroke-width: 6px;
    stroke-opacity: 0.5;
  }
}

@media (prefers-reduced-motion: reduce) {
  .tour-ring.primary {
    animation: none;
  }
}

.press-target {
  position: fixed;
  border-radius: 0.5rem;
  cursor: pointer;
}

.gesture {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.125rem 0.5rem;
  border-radius: 9999px;
  box-shadow: 0 0 0 1px var(--ui-border-accented);
  color: var(--ui-text-muted);
}

.gesture.done {
  color: var(--ui-primary);
  box-shadow: 0 0 0 1px var(--ui-primary);
}
</style>

<style>
/* Global: the board's cards are outside the overlay (#110). */
.tour-board-step .board-card-stack {
  pointer-events: none;
}
</style>
