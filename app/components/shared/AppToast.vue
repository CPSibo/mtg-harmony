<template>
  <li
    data-toast
    :role="toast.color === 'error' ? 'alert' : undefined"
    :data-pulsing="toast.bumps ? (toast.bumps % 2 ? 'odd' : 'even') : undefined"
    class="relative overflow-hidden bg-default shadow-lg rounded-lg ring ring-default p-4 flex items-start gap-2.5"
    @keydown.esc="emit('close')"
  >
    <AppIcon
      v-if="toast.icon"
      :name="toast.icon"
      :class="['shrink-0 size-5', ICON[color]]"
    />
    <div class="w-0 flex-1 flex flex-col">
      <div
        v-if="toast.title"
        class="text-sm font-medium text-highlighted"
      >
        {{ toast.title }}
      </div>
      <div
        v-if="toast.description"
        :class="['text-sm text-muted', toast.title && 'mt-1']"
      >
        {{ toast.description }}
      </div>
      <div
        v-if="toast.actions?.length"
        class="flex items-start gap-1.5 shrink-0 mt-2.5"
      >
        <AppButton
          v-for="(action, i) in toast.actions"
          :key="i"
          size="xs"
          :label="action.label"
          :icon="action.icon"
          :color="action.color ?? color"
          :variant="action.variant"
          @click.stop="act(action)"
        />
      </div>
    </div>
    <button
      v-if="toast.close !== false"
      type="button"
      aria-label="Close"
      class="shrink-0 rounded-md text-muted hover:text-default transition-colors focus-visible:outline-2 focus-visible:outline-inverted"
      @click.stop="emit('close')"
    >
      <AppIcon
        name="i-lucide-x"
        class="block size-5"
      />
    </button>
    <!-- Counts down in CSS, paused and restarted with the timer. -->
    <div
      v-if="duration"
      class="absolute inset-x-0 bottom-0 h-1 overflow-hidden rounded-full bg-accented"
    >
      <div
        :key="toast.bumps"
        :class="['toast-progress size-full rounded-full', BAR[color]]"
        :style="{
          animationDuration: `${duration}ms`,
          animationPlayState: paused ? 'paused' : 'running',
        }"
      />
    </div>
  </li>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue';
import AppButton, { type ButtonColor } from '~/components/shared/AppButton.vue';
import AppIcon from '~/components/shared/AppIcon';
import type { ShownToast, ToastAction } from '~/composables/useToast';

/**
 * One toast (#308), with Nuxt UI 4's classes for the same options. It closes
 * itself after its duration, which stops while `paused` and starts over when
 * it's bumped.
 */
const props = defineProps<{ toast: ShownToast; paused: boolean }>();
const emit = defineEmits<{ close: [] }>();

const color = computed(() => props.toast.color ?? 'primary');
const duration = computed(() => props.toast.duration ?? 5000);

// Spelled out in full so Tailwind finds the classes.
const ICON: Record<ButtonColor, string> = {
  primary: 'text-primary',
  secondary: 'text-secondary',
  success: 'text-success',
  info: 'text-info',
  warning: 'text-warning',
  error: 'text-error',
  neutral: 'text-highlighted',
};
const BAR: Record<ButtonColor, string> = {
  primary: 'bg-primary',
  secondary: 'bg-secondary',
  success: 'bg-success',
  info: 'bg-info',
  warning: 'bg-warning',
  error: 'bg-error',
  neutral: 'bg-inverted',
};

function act(action: ToastAction) {
  action.onClick?.();
  emit('close');
}

// Only read here: plain variables (AGENTS.md).
let timer: ReturnType<typeof setTimeout> | undefined;
let remaining = 0;
let startedAt = 0;

function stop() {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
  remaining -= Date.now() - startedAt;
}

function start() {
  if (!duration.value || props.paused || timer !== undefined) return;
  startedAt = Date.now();
  timer = setTimeout(() => emit('close'), remaining);
}

watch(
  () => props.toast.bumps,
  () => {
    stop();
    remaining = duration.value;
    start();
  },
  { immediate: true },
);
watch(
  () => props.paused,
  (paused) => (paused ? stop() : start()),
);
onBeforeUnmount(stop);
</script>
