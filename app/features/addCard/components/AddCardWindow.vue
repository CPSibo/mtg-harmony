<template>
  <UModal
    v-model:open="addCardStore.addCardWindowIsOpen"
    :ui="{ body: 'flex flex-row gap-3' }"
    title="Add card"
    :modal="false"
    class="min-w-[50svw] top-2 translate-none -translate-x-1/2!"
    @update:open="
      () => {
        searchTerm = '';
      }
    "
  >
    <template #content>
      <UCommandPalette
        ref="palette"
        v-model:search-term="searchTerm"
        :loading="status === 'pending'"
        :groups="groups"
        class="flex-1 h-80"
        size="xl"
        :ui="{
          group: 'flex flex-row flex-wrap',
          item: 'inline-block w-auto',
          itemLabel: 'hidden',
          itemTrailingHighlightedIcon: 'hidden',
        }"
        @update:model-value="onSelect"
      >
        <!-- Tap a result to cast it to a free spot, or drag it onto the
             board to cast it there, like On-deck (#113). -->
        <template #item-leading="{ item }">
          <div class="relative">
            <SharedCardImage
              v-if="item.imageUri"
              :landscape="item.landscape"
              frame-class="w-[min(425px,80vw)]"
              :src="item.imageUri"
              :alt="item.label"
              loading="lazy"
              draggable="false"
              title="Tap to cast, or drag onto the board"
              class="add-card-image cursor-grab touch-none select-none"
              :class="{
                'opacity-40': ghost && dragged?.id === item.id,
                'rotate-180': item.turned,
              }"
              @pointerdown="startDrag($event, item.id)"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="cancelDrag"
            />
            <span
              v-else
              title="Tap to cast, or drag onto the board"
              class="cursor-grab touch-none select-none"
              :class="{ 'opacity-40': ghost && dragged?.id === item.id }"
              @pointerdown="startDrag($event, item.id)"
              @pointermove="onPointerMove"
              @pointerup="onPointerUp"
              @pointercancel="cancelDrag"
            >
              {{ item.label }}
            </span>
            <!-- Steps through the card's sides and turns, like On-deck's
               (#274). Its own press, so it doesn't add the card. -->
            <div
              v-if="item.stepLabel"
              class="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-2"
            >
              <AppButton
                color="neutral"
                variant="solid"
                icon="i-lucide-refresh-cw"
                size="lg"
                :aria-label="`${item.stepLabel}: ${item.label}`"
                :title="item.stepLabel"
                data-aspect-step
                @pointerdown.stop
                @pointerup.stop
                @click.stop.prevent="stepResult(item.id)"
              />
              <span
                v-if="item.note"
                class="rounded bg-default/90 px-2 py-1 text-sm whitespace-nowrap"
              >
                {{ item.note }}
              </span>
            </div>
          </div>
        </template>

        <!-- In the footer so taps on it count as inside the window. -->
        <template #footer>
          <div
            role="group"
            aria-label="Kinds of card to search"
            class="relative inline-flex -space-x-px *:not-only:first:rounded-e-none *:not-only:last:rounded-s-none *:not-last:not-first:rounded-none *:focus-visible:z-[1]"
          >
            <AppButton
              v-for="category in SEARCH_CATEGORIES"
              :key="category.value"
              :label="category.label"
              size="sm"
              :icon="
                isPicked(category.value)
                  ? 'i-lucide-square-check'
                  : 'i-lucide-square'
              "
              :aria-pressed="isPicked(category.value)"
              color="neutral"
              :variant="isPicked(category.value) ? 'solid' : 'outline'"
              @click="addCardStore.toggleCategory(category.value)"
            />
          </div>
        </template>

        <template #empty>
          <p class="py-6 text-center text-sm text-muted">
            {{ emptyMessage }}
          </p>
        </template>
      </UCommandPalette>
    </template>
  </UModal>

  <SharedCastDragGhost
    v-if="dragged"
    :card="dragged"
    :image-uri="pickImageUri(dragged)"
    :at="ghost"
    :width="ghostWidth"
  />
</template>

<script setup lang="ts">
import SharedCardImage from '~/components/shared/CardImage.vue';
import { spellHalf, spellHalfWarning } from '~/features/battlefield/cardFaces';
import { isTokenPrinting } from '~/features/battlefield';
import { undoAction } from '~/composables/useActionToast';
import { useResultAspects } from '../resultAspects';
import { useToast } from '@nuxt/ui/composables';
import UCommandPalette from '@nuxt/ui/components/CommandPalette.vue';
import AppButton from '~/components/shared/AppButton.vue';
import UModal from '@nuxt/ui/components/Modal.vue';
import { refDebounced, useOnline } from '@vueuse/core';
import type { Position } from '@vueuse/core';
import { computed, ref, shallowRef, toRef, useTemplateRef, watch } from 'vue';
import { useCloseOnTouchOutside } from '~/composables/useCloseOnTouchOutside';
import type { CommandPaletteItem } from '@nuxt/ui';
import { useAddCard } from '..';
import { pickImageUri } from '~/composables/useScryfall';
import SharedCastDragGhost from '~/components/shared/CastDragGhost.vue';
import { useDragToCast } from '~/composables/useDragToCast';
import { useBattlefieldStore } from '~/features/battlefield';
import type { ScryfallCard } from '~/types/Scryfall';
import { useSettingsStore } from '~/stores/settings';
import { useCardSearch } from '../useCardSearch';
import {
  buildSearchQuery,
  SEARCH_CATEGORIES,
  type SearchCategory,
} from '../searchQuery';
import {
  castSource,
  useCastAnimation,
  type CastSource,
} from '~/features/castAnimation';

const addCardStore = useAddCard();
const settings = useSettingsStore();

const palette = useTemplateRef<{ $el: Element }>('palette');
useCloseOnTouchOutside(
  toRef(addCardStore, 'addCardWindowIsOpen'),
  () => palette.value?.$el,
);

const searchTerm = ref('');
const searchTermDebounced = refDebounced(searchTerm, 500);
// Offline, it doesn't search at all rather than failing each time (#169).
const online = useOnline();
const query = computed(() =>
  online.value
    ? buildSearchQuery(searchTermDebounced.value, addCardStore.categories)
    : '',
);

const isPicked = (category: SearchCategory) =>
  addCardStore.categories.includes(category);

const { cards, status } = useCardSearch(query);

const emptyMessage = computed(() => {
  if (!online.value)
    return "You're offline. Add Card searches Scryfall, so it works again once you're back online.";
  if (!addCardStore.categories.length)
    return 'Pick at least one kind of card to search.';
  if (status.value === 'error') return 'Search failed. Try again.';
  if (status.value === 'success') return 'No cards found.';
  return 'Type a card name to search Scryfall.';
});

const aspects = useResultAspects();
// Each search's results start on their fronts.
watch(cards, () => aspects.reset());

function stepResult(id: string) {
  const card = cards.value?.find((f) => f.id === id);
  if (card) aspects.step(card);
}

const mappedCards = computed(() => {
  return (
    cards.value?.map((card) => ({
      id: card.id,
      label: card.name,
      imageUri: settings.imagesEnabled ? aspects.imageOf(card) : null,
      landscape: aspects.landscapeOf(card),
      turned: aspects.aspectOf(card).turned,
      stepLabel: aspects.hasAspects(card) ? aspects.stepLabel(card) : undefined,
      note: aspects.noteOf(card),
    })) || []
  );
});

const groups = computed(() => [
  {
    id: 'cards',
    items: mappedCards.value,
    // Scryfall already did the search. The palette's own fuzzy filter would
    // run again over these results and hide them (#55).
    ignoreFilter: true,
  },
]);

const battlefield = useBattlefieldStore();

const animateCast = useCastAnimation();
const toast = useToast();

/** The result last pressed, to fly from when it's tapped (#124). */
let pressed: Element | null = null;

function onSelect(item: CommandPaletteItem) {
  const card = cards.value?.find((f) => f.id === item.id);
  if (!card) return;
  // A tap presses the result first; keyboard picks the highlighted one.
  const from =
    pressed ??
    document.querySelector('[data-highlighted] .add-card-image') ??
    null;
  // Where the board menu opened, if it opened the window (#244).
  cast(card, addCardStore.target ?? undefined, castSource(from));
}

/** Casts a result: to a free spot in view, or centered on a board point. */
function cast(card: ScryfallCard, at?: Position, source?: CastSource | null) {
  // As shown: a mirrored card can lie on any side (#274).
  const aspect = aspects.aspectOf(card);
  const stack = battlefield.castCard(card, 'added', at, aspect);
  void animateCast(stack.id, source ?? null);
  pressed = null;
  // A token's spell half usually wouldn't stay (#271); a mirrored card's
  // is just where the physical card is. Warn, don't block.
  const half = spellHalf(card, aspect);
  if (half && isTokenPrinting(card))
    toast.add({
      ...spellHalfWarning(half),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
      actions: [undoAction(battlefield)],
    });
  aspects.reset();

  cards.value = [];
  searchTerm.value = '';

  addCardStore.closeAddCardWindow();
}

// Drag a result onto the board (#113).

/** The result being pressed or dragged. */
const dragged = shallowRef<ScryfallCard | null>(null);

const {
  ghost,
  ghostWidth,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  cancelDrag,
} = useDragToCast({
  onDrop: (at) => {
    if (dragged.value) cast(dragged.value, at);
  },
});

function startDrag(e: PointerEvent, id: string) {
  pressed = e.currentTarget as Element;
  dragged.value = cards.value?.find((f) => f.id === id) ?? null;
  if (dragged.value) onPointerDown(e);
}
</script>

<style>
.add-card-image {
  height: 300px;
  width: auto;
  object-fit: contain;
  object-position: top;
}
</style>
