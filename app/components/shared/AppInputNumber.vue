<template>
  <!-- Nuxt UI's `UInputNumber` look: the field, outlined, with − and + at
       its ends. -->
  <div
    class="relative inline-flex items-center"
    :class="$attrs.class as string"
  >
    <input
      :id="id"
      ref="input"
      type="number"
      :value="model"
      :min="min"
      :max="max"
      :step="step"
      :disabled="disabled"
      :aria-describedby="describedBy"
      class="w-full appearance-none rounded-md border-0 bg-default px-9 py-1.5 text-center text-base/5 text-highlighted ring ring-inset ring-accented transition-colors placeholder:text-dimmed focus-visible:outline-3 disabled:cursor-not-allowed disabled:opacity-75 [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      :class="FOCUS[color]"
      v-bind="inputAttrs"
      @change="commit"
      @keydown.enter="commit"
      @keydown.up.prevent="stepBy(step)"
      @keydown.down.prevent="stepBy(-step)"
    />
    <!-- Out of the tab order, as Reka's: the arrow keys step the field. -->
    <span class="absolute inset-y-0 start-0 flex items-center ps-1">
      <button
        type="button"
        tabindex="-1"
        aria-label="Decrement"
        :disabled="disabled || (min !== undefined && model <= min)"
        :class="STEPPER"
        @click="stepBy(-step)"
      >
        <span
          class="i-lucide-minus size-5"
          aria-hidden="true"
        />
      </button>
    </span>
    <span class="absolute inset-y-0 end-0 flex items-center pe-1">
      <button
        type="button"
        tabindex="-1"
        aria-label="Increment"
        :disabled="disabled || (max !== undefined && model >= max)"
        :class="STEPPER"
        @click="stepBy(step)"
      >
        <span
          class="i-lucide-plus size-5"
          aria-hidden="true"
        />
      </button>
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, useAttrs, useTemplateRef } from 'vue';
import { useFormFieldControl } from './formField';

/**
 * A whole number (#309): `<input type="number">`, so phones show a keypad
 * with a minus key, and − and + buttons. A typed value commits on Enter or
 * blur, clamped to `min` and `max`; an emptied field commits 0, clamped.
 * The arrow keys step it and commit at once, as Reka's did.
 * Its class goes on the wrapper, other attributes on the input.
 */

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    min?: number;
    max?: number;
    step?: number;
    disabled?: boolean;
    /** The focus ring's color. */
    color?: 'primary' | 'secondary';
  }>(),
  { min: undefined, max: undefined, step: 1, color: 'primary' },
);

const model = defineModel<number>({ required: true });

const FOCUS = {
  primary: 'outline-primary/25 focus-visible:ring-primary',
  secondary: 'outline-secondary/25 focus-visible:ring-secondary',
};

const STEPPER =
  'inline-flex items-center rounded-md p-1.5 text-muted transition-colors hover:text-default focus-visible:outline-3 outline-inverted/25 disabled:cursor-not-allowed disabled:opacity-75 disabled:hover:text-muted';

const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { class: _, ...rest } = attrs;
  return rest;
});

const { id, describedBy } = useFormFieldControl();
const input = useTemplateRef('input');

const clamp = (value: number) =>
  Math.min(props.max ?? Infinity, Math.max(props.min ?? -Infinity, value));

function set(value: number) {
  const next = clamp(value);
  if (next !== model.value) model.value = next;
  // Shows the value even when it didn't change, as after typing past max.
  if (input.value) input.value.value = String(next);
}

/** What's typed, as a whole number; an empty field is 0. */
function typed() {
  const text = input.value?.value.trim() ?? '';
  const value = text === '' ? 0 : Number(text);
  return Number.isFinite(value) ? Math.round(value) : model.value;
}

function commit() {
  set(typed());
}

/** A button or arrow key: from what's typed, so a step doesn't lose it. */
function stepBy(delta: number) {
  set(typed() + delta);
}
</script>
