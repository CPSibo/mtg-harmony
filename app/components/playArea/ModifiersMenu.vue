<template>
  <UModal
    v-if="!!card"
    v-model:open="open"
    :ui="{
      body: 'modifiers-menu grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2',
      header: 'flex justify-between',
      footer: 'flex justify-between',
    }"
    class="min-w-[60svw]"
    :fullscreen="smallScreen"
    :scrollable="!smallScreen"
    @after:leave="emit('after:leave')"
  >
    <template #title>
      <div
        class="flex items-center gap-3 text-sm md:text-lg lg:text-xl xl:text-2xl"
      >
        <UIcon name="i-lucide-wrench" />
        Modifiers
      </div>
    </template>

    <template #close>
      <UButton
        icon="i-lucide-check"
        color="primary"
        variant="solid"
        size="lg"
        tabindex="0"
      >
        Save & close
      </UButton>
    </template>

    <template #body>
      <!-- +1/+1 and -1/-1 counters cancel out, so one signed number holds
           both (#263): -1/-1 sits by minus, +1/+1 by plus. -->
      <div
        :class="[
          'pt-counters col-span-full flex flex-col items-center gap-2 rounded-md border p-4 transition-colors',
          ptCounters !== 0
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
            :model-value="ptCounters"
            :format-options="{ signDisplay: 'exceptZero' }"
            :ui="{ base: 'w-28' }"
            aria-label="+1/+1 and -1/-1 counters"
            @update:model-value="
              (value) =>
                card &&
                battlefield.setModifierCount(card, PT_COUNTERS, value ?? 0)
            "
          />
          <span
            class="flex items-center gap-1 text-neutral-700 dark:text-neutral-300"
          >
            +1/+1
            <span class="ms ms-counter-plus ms-2x" />
          </span>
        </div>
        <span class="text-xs text-muted">
          +1/+1 and -1/-1 counters cancel each other out.
        </span>
      </div>

      <div
        v-for="modifier in OTHER_MODIFIERS"
        :key="modifier.key"
        :class="[
          'modifier-card flex flex-col items-center gap-1 rounded-md border p-4 text-center transition-colors',
          getModCount(modifier.key) > 0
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

        <UInputNumber
          color="secondary"
          :value="getModCount(modifier.key)"
          :min="0"
          @update:model-value="
            (value) =>
              card &&
              battlefield.setModifierCount(card, modifier.key, value ?? 0)
          "
        />
      </div>
    </template>

    <template #footer="{ close }">
      <UButton
        icon="i-lucide-trash"
        color="error"
        variant="ghost"
        size="lg"
        tabindex="-1"
        @click="removeAllCounters"
      >
        Remove all
      </UButton>

      <UButton
        icon="i-lucide-check"
        color="primary"
        variant="solid"
        size="lg"
        tabindex="0"
        @click="close"
      >
        Save & close
      </UButton>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import SharedModifierSymbol from '~/components/shared/ModifierSymbol.vue';
import UButton from '@nuxt/ui/components/Button.vue';
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import UIcon from '@nuxt/ui/runtime/vue/components/Icon.vue';
import UInputNumber from '@nuxt/ui/components/InputNumber.vue';
import UModal from '@nuxt/ui/components/Modal.vue';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { computed } from 'vue';
import { useBattlefieldStore } from '~/features/battlefield';
import {
  OTHER_MODIFIERS,
  PT_COUNTERS,
  type ModifierKey,
} from '~/types/MtgConcepts';
import type { BoardCard } from '~/types/PlayArea';

const smallScreen = useSmallScreen();
const open = defineModel<boolean>('open', { default: false });

/** Once the window has finished closing. */
const emit = defineEmits<{ 'after:leave': [] }>();

const props = defineProps<{
  card: BoardCard | undefined;
}>();

const battlefield = useBattlefieldStore();

function getModCount(key: ModifierKey) {
  return props.card?.modifiers.get(key) ?? 0;
}

/** Signed: positive for +1/+1 counters, negative for -1/-1 (#263). */
const ptCounters = computed(() => getModCount(PT_COUNTERS));

const removeAllCounters = () => {
  if (!props.card) return;

  battlefield.clearModifiers(props.card);
};
</script>

<style lang="css">
.modifier-card {
  /* min-width: 150px; */
}

.modifiers-menu {
  grid-auto-rows: max-content;
}
</style>
