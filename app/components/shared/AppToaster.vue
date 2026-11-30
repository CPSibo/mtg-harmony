<template>
  <!-- While a modal dialog is open the rest of the page is inert and under
       it, so the toasts move into it (#305). -->
  <Teleport :to="topModalLayer ?? 'body'">
    <section
      role="region"
      aria-label="Notifications"
      class="fixed bottom-4 right-4 z-[100] w-[calc(100%-2rem)] sm:w-96"
      @mouseenter="hovered = true"
      @mouseleave="hovered = false"
      @focusin="focused = true"
      @focusout="onFocusOut"
    >
      <!-- A live region, so screen readers read each toast as it comes:
           politely, or at once for an error (`role="alert"`). -->
      <TransitionGroup
        tag="ol"
        name="toast"
        aria-live="polite"
        class="relative flex flex-col gap-4"
      >
        <AppToast
          v-for="toast in toasts"
          :key="toast.id"
          :toast="toast"
          :paused="paused"
          @close="remove(toast.id)"
        />
      </TransitionGroup>
    </section>
  </Teleport>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { computed, ref } from 'vue';
import AppToast from '~/components/shared/AppToast.vue';
import { topModalLayer } from '~/components/shared/dialogLayers';
import { useToast } from '~/composables/useToast';

/**
 * The app's toasts (#308), at the bottom right, newest last. They wait while
 * the pointer is over them, focus is in them or the window is in the
 * background, so their buttons can be reached and read.
 */
const { toasts, remove } = useToast();

const hovered = ref(false);
const focused = ref(false);
const away = ref(false);
const paused = computed(() => hovered.value || focused.value || away.value);

function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget;
  focused.value =
    to instanceof Node && !!(e.currentTarget as HTMLElement).contains(to);
}

useEventListener(window, 'blur', () => (away.value = true));
useEventListener(window, 'focus', () => (away.value = false));
</script>
