<template>
  <button
    type="button"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    class="rounded-md font-medium inline-flex items-center disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-75 aria-disabled:opacity-75 transition-colors text-xs gap-1 hover:bg-primary/75 active:bg-primary/75 disabled:bg-primary aria-disabled:bg-primary outline-primary/25 focus-visible:outline-3 text-black"
    :class="icon ? 'p-1' : 'px-2 py-1'"
  >
    <span
      v-if="icon"
      aria-hidden="true"
      class="shrink-0 size-4"
      :class="ICONS[icon]"
    />
    <slot />
  </button>
</template>

<script setup lang="ts">
/**
 * One of a board stack's action buttons (#290). Every stack mounts four, so
 * this is a plain `<button>` with a plain icon span rather than an
 * `AppButton`, whose classes would fight the background given here. The
 * classes are `AppButton`'s for `size="xs" variant="solid"`, so it looks the
 * same. Give the background with `class`.
 *
 * Extra attributes land on the button, so it works as a menu's trigger.
 */
const ICONS = {
  ellipsis: 'i-lucide-ellipsis',
  copy: 'i-lucide-copy',
  trash: 'i-lucide-trash',
} as const;

defineProps<{
  label: string;
  icon?: keyof typeof ICONS;
  disabled?: boolean;
}>();
</script>
