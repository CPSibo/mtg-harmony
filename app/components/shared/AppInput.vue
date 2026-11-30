<template>
  <!-- Nuxt UI's `UInput` look: outlined, or bare (`none`) inside a bar of
       its own, with an icon at the start that a spinner replaces. -->
  <div
    class="relative inline-flex items-center"
    :class="$attrs.class as string"
  >
    <input
      :id="id"
      ref="input"
      v-model="model"
      :aria-describedby="describedBy"
      class="w-full appearance-none rounded-md border-0 text-highlighted transition-colors placeholder:text-dimmed disabled:cursor-not-allowed disabled:opacity-75"
      :class="[
        size === 'xl'
          ? 'px-3 py-2 text-base gap-2'
          : 'px-2.5 py-1.5 text-base/5',
        leadingIcon && (size === 'xl' ? 'ps-11' : 'ps-9'),
        variant === 'none'
          ? 'bg-transparent focus:outline-none'
          : 'bg-default ring ring-inset ring-accented outline-primary/25 focus-visible:outline-3 focus-visible:ring-primary',
        highlight && 'ring ring-inset ring-error!',
        inputClass,
      ]"
      v-bind="inputAttrs"
    />
    <span
      v-if="leadingIcon"
      class="absolute inset-y-0 start-0 flex items-center"
      :class="size === 'xl' ? 'ps-3' : 'ps-2.5'"
    >
      <span
        :class="[
          leadingIcon,
          loading && 'animate-spin',
          size === 'xl' ? 'size-6' : 'size-5',
        ]"
        class="shrink-0 text-dimmed"
        aria-hidden="true"
      />
    </span>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, useAttrs, useTemplateRef } from 'vue';
import { useFormFieldControl } from './formField';

/**
 * A text field (#309). Its class goes on the wrapper, other attributes and
 * listeners on the input. `autofocus` focuses it once mounted, as Nuxt UI's
 * did, outside a dialog too.
 */

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    /** A Lucide class shown at the start. */
    icon?: string;
    /** A spinner in the icon's place. */
    loading?: boolean;
    size?: 'md' | 'xl';
    variant?: 'outline' | 'none';
    /** An error ring, for a value that won't be taken. */
    highlight?: boolean;
    autofocus?: boolean;
    /** Classes for the input itself, e.g. `text-center`. */
    inputClass?: string;
  }>(),
  { icon: undefined, size: 'md', variant: 'outline', inputClass: undefined },
);

const model = defineModel<string>({ default: '' });

const leadingIcon = computed(() =>
  props.loading ? 'i-lucide-loader-circle' : props.icon,
);

const attrs = useAttrs();
const inputAttrs = computed(() => {
  const { class: _, ...rest } = attrs;
  return rest;
});

const { id, describedBy } = useFormFieldControl();
const input = useTemplateRef('input');

onMounted(() => {
  if (props.autofocus) input.value?.focus();
});

defineExpose({ focus: () => input.value?.focus(), input });
</script>
