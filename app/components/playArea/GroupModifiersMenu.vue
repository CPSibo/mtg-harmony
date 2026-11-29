<template>
  <UModal
    v-model:open="open"
    :ui="{
      body: 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2 auto-rows-max',
      footer: 'flex justify-between',
    }"
    class="min-w-[60svw]"
    :fullscreen="smallScreen"
    :scrollable="!smallScreen"
    :title="`Counters and keywords on ${cards.length} cards`"
    description="Adds to or takes from each card's own count"
  >
    <template #body>
      <!-- +1/+1 and -1/-1 counters cancel out on each card (#263). The box
           shows what this window has added, not any card's own count. -->
      <div
        :class="[
          'pt-counters col-span-full flex flex-col items-center gap-2 rounded-md border p-4 text-center transition-colors',
          holders(PT_COUNTERS) > 0
            ? 'border-primary-500 bg-primary-50 dark:border-primary-400 dark:bg-primary-900/20'
            : 'border-neutral-200 dark:border-neutral-700',
        ]"
      >
        <div class="flex items-center gap-3">
          <span
            class="flex items-center gap-1 text-neutral-700 dark:text-neutral-300"
          >
            <span class="ms ms-counter-minus ms-2x" />
            -1/-1
          </span>
          <UInputNumber
            color="secondary"
            :model-value="ptAdded"
            :format-options="{ signDisplay: 'exceptZero' }"
            :ui="{ base: 'w-28' }"
            aria-label="+1/+1 or -1/-1 counters to add"
            @update:model-value="addPtCounters"
          />
          <span
            class="flex items-center gap-1 text-neutral-700 dark:text-neutral-300"
          >
            +1/+1
            <span class="ms ms-counter-plus ms-2x" />
          </span>
        </div>
        <span class="text-xs text-muted">
          Added to each card's existing counters
        </span>
      </div>

      <div
        v-for="modifier in OTHER_MODIFIERS"
        :key="modifier.key"
        :class="[
          'flex flex-col items-center gap-1 rounded-md border p-4 text-center transition-colors',
          holders(modifier.key) > 0
            ? 'border-primary-500 bg-primary-50 dark:border-primary-400 dark:bg-primary-900/20'
            : 'border-neutral-200 dark:border-neutral-700',
        ]"
      >
        <SharedModifierSymbol
          :symbol="modifier.symbol"
          class="ms-2x"
        />
        <span class="truncate text-neutral-700 dark:text-neutral-300">
          {{ modifier.name }}
        </span>
        <span class="text-xs text-muted">
          {{
            holders(modifier.key)
              ? `on ${holders(modifier.key)} of ${cards.length}`
              : 'on none'
          }}
        </span>
        <div class="flex gap-1">
          <UButton
            icon="i-lucide-minus"
            color="neutral"
            variant="outline"
            size="sm"
            :aria-label="`Remove ${modifier.name}`"
            :disabled="!holders(modifier.key)"
            @click="battlefield.changeModifier(cards, modifier.key, -1)"
          />
          <UButton
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            size="sm"
            :aria-label="`Add ${modifier.name}`"
            @click="battlefield.changeModifier(cards, modifier.key, 1)"
          />
        </div>
      </div>
    </template>
    <template #footer="{ close }">
      <UButton
        icon="i-lucide-trash"
        color="error"
        variant="ghost"
        size="lg"
        @click="battlefield.clearModifiersOf(cards)"
      >
        Clear all
      </UButton>
      <UButton
        icon="i-lucide-check"
        color="primary"
        size="lg"
        @click="close"
      >
        Done
      </UButton>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import SharedModifierSymbol from '~/components/shared/ModifierSymbol.vue';
import UButton from '@nuxt/ui/components/Button.vue';
import UInputNumber from '@nuxt/ui/components/InputNumber.vue';
import UModal from '@nuxt/ui/components/Modal.vue';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { ref, watch } from 'vue';
import { useBattlefieldStore } from '~/features/battlefield';
import {
  OTHER_MODIFIERS,
  PT_COUNTERS,
  type ModifierKey,
} from '~/types/MtgConcepts';
import type { BoardCard } from '~/types/PlayArea';

/**
 * Counters and keywords on several cards at once (#221). Each button changes
 * every card's own count by one, so a card with three +1/+1 counters gets a
 * fourth rather than being set to one.
 */
const smallScreen = useSmallScreen();
const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ cards: readonly BoardCard[] }>();

const battlefield = useBattlefieldStore();

/**
 * +1/+1 counters (negative for -1/-1) this window has added to each card
 * since it opened (#263). Each change adds the difference to every card, so
 * each keeps its own count.
 */
const ptAdded = ref(0);
watch(open, (isOpen) => {
  if (isOpen) ptAdded.value = 0;
});

function addPtCounters(value: number | null) {
  const next = value ?? 0;
  battlefield.changeModifier(props.cards, PT_COUNTERS, next - ptAdded.value);
  ptAdded.value = next;
}

/** How many of the cards have `key` (either kind, for P/T counters). */
const holders = (key: ModifierKey) =>
  props.cards.filter((c) => c.modifiers.has(key)).length;
</script>
