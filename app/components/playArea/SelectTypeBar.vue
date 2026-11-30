<template>
  <div
    class="select-type-bar fixed left-1/2 -translate-x-1/2 top-[calc(3.25rem+env(safe-area-inset-top))] flex items-center gap-1 rounded-full bg-elevated/90 ring ring-default shadow-lg ps-1 pe-1 py-1"
    role="search"
    aria-label="Select by type"
  >
    <AppInput
      :model-value="select.query"
      icon="i-lucide-square-dashed-mouse-pointer"
      placeholder="Select by type, e.g. Goblin"
      aria-label="Select by type"
      variant="none"
      autofocus
      class="w-64"
      @update:model-value="(v) => select.setQuery(String(v))"
      @keydown.enter.prevent="select.done()"
      @keydown.esc.prevent="select.cancel()"
    />
    <span
      class="text-sm text-muted whitespace-nowrap px-1"
      aria-live="polite"
    >
      {{ status }}
    </span>
    <AppButton
      icon="i-lucide-check"
      color="neutral"
      variant="ghost"
      size="sm"
      round
      title="Done (Enter)"
      aria-label="Done"
      @click="select.done()"
    />
    <AppButton
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      size="sm"
      round
      title="Cancel (Esc)"
      aria-label="Cancel"
      @click="select.cancel()"
    />
  </div>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppInput from '~/components/shared/AppInput.vue';
import { computed } from 'vue';
import { useSelectByType } from '~/features/battlefield';

// Select by type (#220): selects as the player types.
const select = useSelectByType();

const status = computed(() => {
  if (!select.query.trim()) return '';
  const n = select.matches.length;
  if (!n) return 'No matches';
  return n === 1 ? '1 stack' : `${n} stacks`;
});
</script>
