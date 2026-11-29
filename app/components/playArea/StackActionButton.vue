<template>
  <button
    type="button"
    :aria-label="label"
    :title="label"
    :disabled="disabled"
    class="rounded-md font-medium inline-flex items-center disabled:cursor-not-allowed aria-disabled:cursor-not-allowed disabled:opacity-75 aria-disabled:opacity-75 transition-colors text-xs gap-1 hover:bg-primary/75 active:bg-primary/75 disabled:bg-primary aria-disabled:bg-primary outline-primary/25 focus-visible:outline-3 text-black"
    :class="icon ? 'p-1' : 'px-2 py-1'"
  >
    <svg
      v-if="icon"
      aria-hidden="true"
      class="shrink-0 size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="2"
    >
      <template v-if="icon === 'ellipsis'">
        <circle
          cx="12"
          cy="12"
          r="1"
        />
        <circle
          cx="19"
          cy="12"
          r="1"
        />
        <circle
          cx="5"
          cy="12"
          r="1"
        />
      </template>
      <template v-else-if="icon === 'copy'">
        <rect
          width="14"
          height="14"
          x="8"
          y="8"
          rx="2"
          ry="2"
        />
        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
      </template>
      <path
        v-else
        d="M10 11v6m4-6v6m5-11v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"
      />
    </svg>
    <slot />
  </button>
</template>

<script setup lang="ts">
/**
 * One of a board stack's action buttons (#290). Every stack mounts four, so
 * this is a plain `<button>` with its icon inlined rather than a `UButton`
 * and `UIcon` (about five component instances each). The classes are what
 * `UButton` renders for `size="xs" variant="solid"`, so it looks the same,
 * but it won't follow a change to Nuxt UI's theme by itself. The icons are
 * Lucide's `ellipsis`, `copy` and `trash`. Give the background with `class`.
 *
 * Extra attributes land on the button, so it works as a menu's trigger.
 */
defineProps<{
  label: string;
  icon?: 'ellipsis' | 'copy' | 'trash';
  disabled?: boolean;
}>();
</script>
