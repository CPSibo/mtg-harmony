<template>
  <AppButton
    variant="solid"
    color="primary"
    size="xl"
    title="Show on-deck card"
    data-tour="on-deck-button"
    icon="i-lucide-scan-search"
    aria-haspopup="dialog"
    :aria-expanded="drawerIsOpen"
    @click="drawerIsOpen = !drawerIsOpen"
  >
    <!-- An icon only on phones, where the top row is short of room (#240). -->
    <span class="max-sm:sr-only">On-deck</span>
  </AppButton>

  <!-- Not modal, so the board stays usable beside it. Closing hands focus
       back to the button only if focus was still in the panel (#229). -->
  <AppDialog
    v-model:open="drawerIsOpen"
    side="left"
    title="On-deck"
    description="Fetch random non-land, paper cards"
    :modal="false"
    :dismissible="false"
    data-tour="on-deck"
    :ui="{
      content: 'border-primary-900! border-r-3',
      body: 'flex flex-col',
    }"
    @after:enter="fullyOpen = true"
  >
    <template #body>
      <!-- A press anywhere in the panel keeps it open after a cast. -->
      <div
        class="contents"
        @pointerdown="stopHold"
      >
        <div
          ref="display"
          class="on-deck-display"
        >
          <div
            v-if="loading"
            class="mtg-card-display fit animate-pulse rounded-md bg-elevated"
          />
          <SharedCardImage
            v-else-if="!!imageUri && settings.imagesEnabled"
            :landscape="landscape"
            :frame-style="{ width: 'min(100cqw, 100cqh * 17 / 12)' }"
            :src="imageUri"
            :alt="card?.scryfallInfo.name ?? 'Missing card'"
            class="mtg-card-display fit cursor-grab touch-none select-none"
            :class="{
              'opacity-40': ghost,
              invisible: faceDown,
              'rotate-180': aspect.turned,
            }"
            draggable="false"
            tabindex="0"
            title="Tap to enlarge, or drag onto the board to cast"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="cancelDrag"
            @click="enlarged = true"
            @keydown.enter.prevent="enlarged = true"
            @keydown.space.prevent="enlarged = true"
          />
          <SharedCardText
            v-else-if="!!card"
            :card="card.scryfallInfo"
            :face="textFace"
            role="img"
            :aria-label="card.scryfallInfo.name"
            class="h-full cursor-grab touch-none select-none"
            :class="{ 'opacity-40': ghost, invisible: faceDown }"
            title="Drag onto the board to cast"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerUp"
            @pointercancel="cancelDrag"
          />
          <SharedPlaceholder
            v-else
            class="mtg-card-display fit"
            :class="{ 'cursor-pointer': !cantFetch }"
            @click="!cantFetch && goNext()"
          >
            <div class="flex flex-col gap-3 items-center text-center">
              <AppIcon
                :name="
                  cantFetch
                    ? 'i-lucide-wifi-off'
                    : 'i-lucide-arrow-down-to-line'
                "
                class="text-primary text-4xl"
              />
              {{ cantFetch ? 'Offline' : 'Tap to fetch next card' }}
            </div>
          </SharedPlaceholder>

          <!-- The next card face down, until it flips over. After the card, so
             the card stays the display's first child. -->
          <div
            v-if="showBack"
            ref="back"
            class="on-deck-back mtg-card-display"
            aria-hidden="true"
          >
            <AppIcon
              name="i-lucide-scan-search"
              class="text-5xl"
            />
          </div>
        </div>

        <!-- Steps through the card's sides and turns (#266). -->
        <div
          v-if="hasAspects"
          class="mt-3 flex shrink-0 items-center justify-center gap-3"
        >
          <AppButton
            color="neutral"
            variant="subtle"
            icon="i-lucide-refresh-cw"
            size="lg"
            :aria-label="stepLabel"
            :title="stepLabel"
            data-aspect-step
            @click="stepAspect"
          />
          <span
            v-if="castNote || halfNote"
            class="text-sm text-muted"
          >
            {{ castNote ?? halfNote }}
          </span>
        </div>

        <p
          v-if="!online"
          role="status"
          class="mt-3 flex items-center gap-2 text-sm text-muted"
        >
          <AppIcon
            name="i-lucide-wifi-off"
            class="shrink-0"
          />
          {{ OFFLINE_MESSAGE }}
        </p>

        <div class="mt-5 grid shrink-0 grid-cols-1 md:grid-cols-2 gap-4">
          <AppButton
            color="secondary"
            variant="subtle"
            icon="i-lucide-arrow-left"
            :disabled="!canGoPrevious"
            size="xl"
            @click="prev"
          >
            Prev card
          </AppButton>

          <AppButton
            color="primary"
            variant="subtle"
            icon="i-lucide-arrow-right"
            :loading="loading"
            :disabled="cantFetch"
            size="xl"
            @click="goNext"
          >
            Next card
          </AppButton>

          <AppButton
            color="secondary"
            variant="subtle"
            icon="i-lucide-user-plus"
            :loading="loading"
            :disabled="!card?.id"
            size="xl"
            class="md:col-span-2"
            data-tour="cast-to-board"
            @click="cast()"
          >
            Cast to board
          </AppButton>

          <!-- For what doesn't stay, such as instants and sorceries (#175). -->
          <AppButton
            color="info"
            variant="subtle"
            icon="i-lucide-skull"
            :loading="loading"
            :disabled="!card?.id"
            size="xl"
            class="md:col-span-2"
            @click="castToGraveyard"
          >
            Cast to graveyard
          </AppButton>

          <AppButton
            color="error"
            variant="ghost"
            icon="i-lucide-x"
            :loading="loading"
            :disabled="!card?.id"
            size="xl"
            class="md:col-span-2"
            @click="clear"
          >
            Clear
          </AppButton>
        </div>
      </div>
    </template>
  </AppDialog>

  <SharedCardLightbox
    v-if="imageUri"
    v-model:open="enlarged"
    :src="imageUri"
    :alt="card?.scryfallInfo.name ?? ''"
    :landscape="landscape"
    :turned="aspect.turned"
  />

  <DiscordFetcherCastHalfModal
    :card="halfCast && card ? card.scryfallInfo : null"
    @choose="castHalf"
    @cancel="halfCast = null"
  />

  <SharedCastDragGhost
    v-if="card"
    :card="card.scryfallInfo"
    :image-uri="imageUri"
    :aspect="aspect"
    :at="ghost"
    :width="ghostWidth"
  />
</template>

<script setup lang="ts">
import SharedCardImage from '~/components/shared/CardImage.vue';
import {
  FRONT_ASPECT,
  aspectFace,
  aspectStepLabel,
  cardAspects,
  castAspect,
  asksHalf,
  isLandscape,
  nextAspect,
  shownImageUri,
  spellHalf,
  spellHalfWarning,
  type CardAspect,
} from '~/features/battlefield/cardFaces';
import { undoAction } from '~/composables/useActionToast';
import AppButton from '~/components/shared/AppButton.vue';
import AppIcon from '~/components/shared/AppIcon';
import AppDialog from '~/components/shared/AppDialog.vue';
import SharedCardLightbox from '~/components/shared/CardLightbox.vue';
import SharedCardText from '~/components/shared/CardText.vue';
import DiscordFetcherCastHalfModal from '~/features/discordFetcher/components/CastHalfModal.vue';
import SharedCastDragGhost from '~/components/shared/CastDragGhost.vue';
import SharedPlaceholder from '~/components/shared/Placeholder.vue';
import { useSettingsStore } from '~/stores/settings';
import { useToast } from '~/composables/useToast';
import { storeToRefs } from 'pinia';
import { useOnline, type Position } from '@vueuse/core';
import {
  computed,
  nextTick,
  onScopeDispose,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import {
  castSource,
  playRevealAnimation,
  reducedMotion,
  useCastAnimation,
  useGraveyardAnimation,
} from '~/features/castAnimation';
import { useDragToCast } from '~/composables/useDragToCast';
import { useBattlefieldStore, useSelectionStore } from '~/features/battlefield';
import { OFFLINE_MESSAGE, useDiscordFetcherStore } from '..';
import { onDeckOpen } from '../state';
import { useWidget } from '~/features/widgets';

const toast = useToast();
const battlefield = useBattlefieldStore();

// Shared, so the tour can open it (#110).
const drawerIsOpen = onDeckOpen;

const discordFetchStore = useDiscordFetcherStore();
const { card, canGoPrevious, nextNeedsNetwork } =
  storeToRefs(discordFetchStore);

// Offline, Next card still works through cards already queued or shown (#169).
const online = useOnline();
const cantFetch = computed(() => !online.value && nextNeedsNetwork.value);

const settings = useSettingsStore();

const loading = ref(false);

// The side the card is previewed on, and whether it's turned (#266). Each
// card starts on its front.
const aspect = ref<CardAspect>({ ...FRONT_ASPECT });
watch(card, () => (aspect.value = { ...FRONT_ASPECT }));
const hasAspects = computed(
  () => !!card.value && cardAspects(card.value.scryfallInfo).length > 1,
);
const stepLabel = computed(() =>
  card.value
    ? aspectStepLabel(
        aspect.value,
        nextAspect(card.value.scryfallInfo, aspect.value),
      )
    : '',
);
const stepAspect = () => {
  if (card.value)
    aspect.value = nextAspect(card.value.scryfallInfo, aspect.value);
};
/** Says how a cast differs from the preview, when it does. */
const castNote = computed(() => {
  if (!card.value) return null;
  const cast = castAspect(card.value.scryfallInfo, aspect.value);
  if (cast.flipped !== aspect.value.flipped) return 'Casts face up';
  if (cast.turned !== aspect.value.turned) return 'Casts upright';
  return null;
});

/**
 * The spell the cast casts, if any (#271): the half picked of a split or
 * adventure card, or a modal double-faced card's instant or sorcery back,
 * which the note under the step button names.
 */
const half = computed(
  () =>
    card.value &&
    spellHalf(
      card.value.scryfallInfo,
      castAspect(card.value.scryfallInfo, aspect.value),
    ),
);
const halfNote = computed(() => half.value && `Casts ${half.value.name}`);

/** The card as previewed. */
const preview = computed(
  () => card.value && { ...card.value, ...aspect.value },
);
const imageUri = computed(() =>
  preview.value ? shownImageUri(preview.value) : '',
);
const landscape = computed(() => !!preview.value && isLandscape(preview.value));
const textFace = computed(() =>
  card.value ? aspectFace(card.value.scryfallInfo, aspect.value) : undefined,
);

// The On-deck card blown up to fill the screen, for reading it (#176).
const enlarged = ref(false);
watch(card, () => (enlarged.value = false));

const display = useTemplateRef<HTMLDivElement>('display');
const back = useTemplateRef<HTMLDivElement>('back');

/** How long the next card's flip takes, in ms. */
const REVEAL_DURATION = 500;
/** How long a side pane stays open after a cast, so the flip shows, in ms. */
const HOLD_AFTER_CAST = 750;

/** The panel has finished sliding in, so a flip can be seen whole. */
const fullyOpen = ref(false);

// A new card shows face down, then flips over: at once while the panel is
// open, or once it has opened. 'pending' is face down, waiting.
const reveal = ref<'none' | 'pending' | 'flipping'>('none');
const showBack = computed(
  () => reveal.value !== 'none' && !!card.value && !loading.value,
);
const faceDown = computed(() => reveal.value === 'pending');

/** The card about to show flips over, unless motion is reduced (#212). */
const revealNext = () => {
  reveal.value = reducedMotion() ? 'none' : 'pending';
};

/** The card shown, or the skeleton or placeholder: the display's first child. */
const face = () => display.value?.firstElementChild as HTMLElement | null;

/** Lays the back over the face, which may be landscape or text. */
const placeBack = () => {
  const cardFace = face();
  if (!cardFace || !back.value) return;
  Object.assign(back.value.style, {
    left: `${cardFace.offsetLeft}px`,
    top: `${cardFace.offsetTop}px`,
    width: `${cardFace.offsetWidth}px`,
    height: `${cardFace.offsetHeight}px`,
  });
};

watch(showBack, (shown) => shown && placeBack(), { flush: 'post' });

watch([reveal, fullyOpen, showBack], async () => {
  if (reveal.value !== 'pending' || !fullyOpen.value || !showBack.value) return;
  await nextTick();
  const cardFace = face();
  if (reveal.value !== 'pending' || !cardFace || !back.value) return;

  placeBack();
  reveal.value = 'flipping';
  await playRevealAnimation(cardFace, back.value, REVEAL_DURATION);
  if (reveal.value === 'flipping') reveal.value = 'none';
});

// Opening On-deck is outside selection mode (#235).
const selection = useSelectionStore();
watch(drawerIsOpen, (open) => {
  if (open) selection.setMode(false);
  else {
    fullyOpen.value = false;
    stopHold();
    // Closed mid-flip: the card is face up by the time it opens again.
    if (reveal.value === 'flipping') reveal.value = 'none';
  }
});

/** The panel is a side pane, with the board beside it, not full screen. */
const isSidePane = () => {
  const box = display.value
    ?.closest('[role="dialog"]')
    ?.getBoundingClientRect();
  return !!box && box.width < window.innerWidth;
};

let holdTimer: ReturnType<typeof setTimeout> | undefined;
function stopHold() {
  clearTimeout(holdTimer);
  holdTimer = undefined;
}

/** Closes the panel, once any flip under way has finished. */
function closeOnceFlipped() {
  if (reveal.value === 'flipping') {
    holdTimer = setTimeout(closeOnceFlipped, 50);
    return;
  }
  holdTimer = undefined;
  drawerIsOpen.value = false;
}

/**
 * After a cast the next card shows (Discord reveals one) and flips over. A
 * side pane stays open a moment for that, then closes; a press in it keeps
 * it open. Full screen, it closes at once to uncover the cast, and the flip
 * waits for it to open again; so does a flip whose card hasn't come in time.
 */
const afterCast = (nextCard: Promise<unknown>) => {
  revealNext();
  loading.value = true;
  void nextCard.finally(() => {
    loading.value = false;
    if (!card.value) reveal.value = 'none';
  });

  stopHold();
  if (reveal.value === 'none' || !fullyOpen.value || !isSidePane())
    drawerIsOpen.value = false;
  else holdTimer = setTimeout(closeOnceFlipped, HOLD_AFTER_CAST);
};

const animateCast = useCastAnimation();

const goNext = async () => {
  try {
    revealNext();
    loading.value = true;

    const result = await discordFetchStore.next();

    if (!result.success) {
      toast.add({
        title: 'Fetch Error',
        description: result.error ?? 'Could not fetch card',
        color: 'error',
      });
    }
  } finally {
    loading.value = false;
    if (!card.value) reveal.value = 'none';
  }
};

/** Steps back, showing the card face up: it has been seen. */
const prev = () => {
  reveal.value = 'none';
  discordFetchStore.prev();
};

const clear = () => {
  reveal.value = 'none';
  discordFetchStore.clearCard();
};

/**
 * A split or adventure card's cast waiting on which half (#271): where it goes, asked in
 * a window first, like a Room's doors.
 */
const halfCast = ref<
  { to: 'board'; at?: Position } | { to: 'graveyard' } | null
>(null);

/** Asks a split or adventure card's half first; anything else casts straight away. */
const askingHalf = (pending: NonNullable<typeof halfCast.value>) => {
  if (!card.value || !asksHalf(card.value.scryfallInfo)) return false;
  halfCast.value = pending;
  return true;
};

/** Casts the card on the half picked, where it was going. */
const castHalf = (half: CardAspect) => {
  const pending = halfCast.value;
  halfCast.value = null;
  if (!pending) return;
  aspect.value = half;
  if (pending.to === 'board') castToBoard(pending.at);
  else graveyardNow();
};

/** Casts the card: to a free spot in view, or centered on a board point. */
const cast = (at?: Position) => {
  if (!askingHalf({ to: 'board', at })) castToBoard(at);
};

const castToBoard = (at?: Position) => {
  // Copied before the next card shows; a drop has no flight (#124). A card
  // cast on another aspect than previewed lands as previewed, then flips
  // over (#266), dropped or not.
  const shown = castSource(face());
  const source = at ? null : shown;
  const landAs = castNote.value ? shown : null;

  // A fresh copy, so casting the same card twice gives two cards (#23).
  const castHalf = half.value;
  const result = discordFetchStore.castToBoard(at, aspect.value);
  if (!result) return;
  // A copy, so a token: its spell half usually wouldn't stay (#271). Warn,
  // don't block; Undo takes it back.
  if (castHalf)
    toast.add({
      ...spellHalfWarning(castHalf),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
      actions: [undoAction(battlefield)],
    });
  void animateCast(result.stack.id, source, landAs);
  afterCast(result.next);
};

const animateGraveyard = useGraveyardAnimation();

/** Casts the card without a stack (#175): logged, then gone. */
const castToGraveyard = () => {
  if (!askingHalf({ to: 'graveyard' })) graveyardNow();
};

const graveyardNow = () => {
  if (!card.value) return;
  const source = castSource(face());
  const nextCard = discordFetchStore.castToGraveyard(aspect.value);
  void animateGraveyard(source);
  afterCast(nextCard);
};

/** The card can be cast or cleared, as the panel's buttons go (#343). */
const canAct = () => !!card.value?.id && !loading.value;

/** What a cast command says; nothing yet if it asks for a half first (#343). */
const castToast = (to: 'board' | 'graveyard') =>
  card.value && !asksHalf(card.value.scryfallInfo)
    ? `Cast ${card.value.scryfallInfo.name} to the ${to}`
    : '';

// The panel's actions in the palette (#218). Next and Previous open the panel
// to show the card (#237); the rest work with it closed, and a cast then has
// no flight from the panel.
useWidget({
  id: 'onDeck',
  label: 'On-deck',
  icon: 'i-lucide-scan-search',
  order: 20,
  hideWithSelection: true,
  commands: [
    {
      id: 'onDeck.toggle',
      label: 'Show or hide On-deck',
      icon: 'i-lucide-scan-search',
      kbds: 'o-o',
      execute: () => (drawerIsOpen.value = !drawerIsOpen.value),
    },
    {
      id: 'onDeck.next',
      label: 'Next card',
      icon: 'i-lucide-arrow-right',
      kbds: 'o-n',
      // Each shows only while its button in the panel works (#235).
      enabled: () => !cantFetch.value && !loading.value,
      execute: () => {
        if (cantFetch.value || loading.value) return;
        drawerIsOpen.value = true;
        void goNext();
      },
    },
    {
      id: 'onDeck.previous',
      label: 'Previous card',
      icon: 'i-lucide-arrow-left',
      kbds: 'o-p',
      enabled: () => canGoPrevious.value,
      execute: () => {
        if (!canGoPrevious.value) return;
        drawerIsOpen.value = true;
        prev();
      },
    },
    {
      id: 'onDeck.turn',
      label: 'Show the next side of the On-deck card',
      icon: 'i-lucide-refresh-cw',
      kbds: 'o-t',
      enabled: () => hasAspects.value,
      execute: () => {
        if (!hasAspects.value) return;
        drawerIsOpen.value = true;
        stepAspect();
      },
    },
    {
      id: 'onDeck.cast',
      label: 'Cast On-deck card to board',
      icon: 'i-lucide-user-plus',
      kbds: 'o-c',
      enabled: canAct,
      toast: () => castToast('board'),
      execute: () => cast(),
      // From the board menu, where it opened (#244).
      executeAt: (at) => cast(at),
    },
    {
      id: 'onDeck.castToGraveyard',
      label: 'Cast On-deck card to graveyard',
      icon: 'i-lucide-skull',
      kbds: 'o-g',
      enabled: canAct,
      toast: () => castToast('graveyard'),
      execute: castToGraveyard,
    },
    {
      id: 'onDeck.clear',
      label: 'Clear On-deck card',
      icon: 'i-lucide-x',
      enabled: canAct,
      toast: () => 'Cleared the On-deck card',
      execute: () => {
        if (card.value) clear();
      },
    },
  ],
});

// Drag to the board (#79).
const {
  ghost,
  ghostWidth,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  cancelDrag,
} = useDragToCast({ onDrop: (at) => cast(at) });

/** How long a drag stays outside the panel before it hides, in ms. */
const HIDE_AFTER_DRAG_OUT = 800;

// While a card is dragged out of the panel, the panel hides after a moment
// to uncover the board behind it. Only where it's a side pane: full screen,
// there's no board beside it to drag to. The panel's box is measured once a
// drag starts; it can't move during one.
let panelBox: DOMRect | null = null;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

const stopHideTimer = () => {
  clearTimeout(hideTimer);
  hideTimer = undefined;
};

// The open state is shared, so a timer left running would close the next panel.
onScopeDispose(() => {
  stopHold();
  stopHideTimer();
});

watch(ghost, (at, before) => {
  if (!at) {
    panelBox = null;
    stopHideTimer();
    return;
  }
  if (!before) {
    const panel = display.value?.closest('[role="dialog"]');
    const box = panel?.getBoundingClientRect();
    panelBox = box && box.width < window.innerWidth ? box : null;
  }
  if (!panelBox || !drawerIsOpen.value) return;

  const inside =
    at.x >= panelBox.left &&
    at.x <= panelBox.right &&
    at.y >= panelBox.top &&
    at.y <= panelBox.bottom;
  if (inside) stopHideTimer();
  else
    hideTimer ??= setTimeout(() => {
      hideTimer = undefined;
      drawerIsOpen.value = false;
    }, HIDE_AFTER_DRAG_OUT);
});
</script>

<style scoped>
/* Takes all the height the buttons leave, not a fixed share of it, so the
   card is as big as the panel allows (#176). */
.on-deck-display {
  position: relative;
  flex: 1 1 0;
  min-height: 12rem;
  container-type: size;
  display: flex;
  justify-content: center;
  align-items: center;
}

/* A plain back, not Magic's: the next card face down, laid over its face. */
.on-deck-back {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--ui-primary);
  background:
    radial-gradient(
      circle,
      color-mix(in oklab, var(--ui-primary) 30%, transparent),
      transparent 70%
    ),
    var(--ui-bg-elevated);
  border: 0.4rem solid color-mix(in oklab, var(--ui-primary) 55%, black);
  pointer-events: none;
}

/* As big as fits both ways. */
.on-deck-display > .fit {
  width: min(100cqw, 100cqh * 12 / 17);
  height: auto;
  aspect-ratio: var(--card-ratio-vertical);
}
</style>
