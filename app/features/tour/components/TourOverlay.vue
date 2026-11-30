<template>
  <!-- A manual popover: the top layer, above On-deck and the menu, which it
       is shown again after. It covers the app, so the tour can't be left
       half done by a stray press. -->
  <div
    ref="root"
    popover="manual"
    class="tour"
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
        class="fill-none stroke-primary stroke-2"
      />
    </svg>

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
</template>

<script setup lang="ts">
import { useEventListener, useRafFn } from '@vueuse/core';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useId,
  useTemplateRef,
  watch,
} from 'vue';
import { appMenu } from '~/components/layout/appMenu';
import AppButton from '~/components/shared/AppButton.vue';
import { useInputModeStore } from '~/stores/inputMode';
import { positionMenu, type Rect, type Side } from '~/utils/positionMenu';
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

/** The menu items its step points at (#110). */
const MENU_ITEMS = ['Settings', 'New game', 'Tour'];

/** What each step points at, found afresh: they mount and move. */
function targets(id: TourStepId | null): Element[] {
  switch (id) {
    case 'onDeck': {
      const panel = document.querySelector('[data-tour="on-deck"]');
      return panel ? [panel] : [];
    }
    case 'card': {
      const stackId = session.demoStackId.value;
      const stack =
        stackId &&
        document.querySelector(`[data-stack-id="${CSS.escape(stackId)}"]`);
      return stack ? [stack] : [];
    }
    case 'menu':
      return [
        ...document.querySelectorAll('[role="menu"] [role="menuitem"]'),
      ].filter((el) => MENU_ITEMS.includes(el.textContent?.trim() ?? ''));
    default:
      return [];
  }
}

/** Where the bubble hangs from its step's targets. */
const SIDES: Partial<Record<TourStepId, Side>> = {
  onDeck: 'right',
  card: 'bottom',
  menu: 'left',
};

/** The space around each target inside its hole. */
const PAD = 6;

// Measured every frame, while the panel slides in or the board moves under
// a card; set only when something moved (AGENTS.md, Reactivity).
const holes = shallowRef<Rect[]>([]);
const bubbleStyle = shallowRef<Record<string, string>>({});

const sameRects = (a: Rect[], b: Rect[]) =>
  a.length === b.length &&
  a.every(
    (r, i) =>
      r.left === b[i]!.left &&
      r.top === b[i]!.top &&
      r.right === b[i]!.right &&
      r.bottom === b[i]!.bottom,
  );

function measure() {
  keepMenuOpen();
  const found = targets(step.value).map((el) => {
    const box = el.getBoundingClientRect();
    return {
      left: Math.round(box.left - PAD),
      top: Math.round(box.top - PAD),
      right: Math.round(box.right + PAD),
      bottom: Math.round(box.bottom + PAD),
    };
  });
  if (!sameRects(found, holes.value)) holes.value = found;
  placeBubble(found);
}

function placeBubble(rects: Rect[]) {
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
  // bubble sits at the bottom, centered.
  if (!anchor || anchor.right - anchor.left > viewport.width * 0.6)
    style = { left: '50%', bottom: '1.5rem', transform: 'translateX(-50%)' };
  else {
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
  if (!el) return;
  if (el.matches(':popover-open')) el.hidePopover();
  el.showPopover();
}

watch(step, async (now) => {
  if (!now) return;
  // The menu opens a tick later, in the top layer: go above it.
  if (now === 'menu') {
    await nextTick();
    await nextTick();
  }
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

// Unmounted mid-tour (Reset app, say): put everything back all the same.
onBeforeUnmount(() => {
  if (step.value) session.finish();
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
}
</style>
