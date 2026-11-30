<template>
  <div
    class="find-bar fixed left-1/2 -translate-x-1/2 top-[calc(3.25rem+env(safe-area-inset-top))] flex items-center gap-1 rounded-full bg-elevated/90 ring ring-default shadow-lg ps-1 pe-1 py-1"
    role="search"
    aria-label="Find on board"
  >
    <AppInput
      ref="input"
      :model-value="find.query"
      icon="i-lucide-search"
      placeholder="Find on board: name, type or text"
      aria-label="Find on board"
      variant="none"
      autofocus
      class="w-64"
      @update:model-value="(v) => find.setQuery(String(v))"
      @keydown.enter.prevent="
        (e: KeyboardEvent) => (e.shiftKey ? find.previous() : find.next())
      "
      @keydown.esc.prevent="find.close()"
    />
    <span
      class="text-sm text-muted whitespace-nowrap px-1"
      aria-live="polite"
    >
      {{ status }}
    </span>
    <AppButton
      icon="i-lucide-chevron-up"
      color="neutral"
      variant="ghost"
      size="sm"
      round
      title="Previous match (Shift+Enter)"
      aria-label="Previous match"
      :disabled="!find.matches.length"
      @click="find.previous()"
    />
    <AppButton
      icon="i-lucide-chevron-down"
      color="neutral"
      variant="ghost"
      size="sm"
      round
      title="Next match (Enter)"
      aria-label="Next match"
      :disabled="!find.matches.length"
      @click="find.next()"
    />
    <AppButton
      icon="i-lucide-x"
      color="neutral"
      variant="ghost"
      size="sm"
      round
      title="Close (Esc)"
      aria-label="Close find"
      @click="find.close()"
    />
  </div>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppInput from '~/components/shared/AppInput.vue';
import { computed } from 'vue';
import { useBoardFind } from '~/features/battlefield';

const find = useBoardFind();

const status = computed(() => {
  if (!find.query.trim()) return '';
  const n = find.matches.length;
  return n ? `${find.position} of ${n}` : 'No matches';
});
</script>
