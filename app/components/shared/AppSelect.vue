<template>
  <!-- A native select, drawn as `USelect` was: outlined, with a chevron. Its
       list is the browser's own, dark through `color-scheme` (#303). -->
  <div
    class="relative inline-flex items-center"
    :class="$attrs.class as string"
  >
    <select
      :id="id"
      v-model="model"
      :aria-describedby="describedBy"
      class="w-full cursor-pointer appearance-none truncate rounded-md border-0 bg-default py-1.5 ps-2.5 pe-9 text-base/5 text-highlighted ring ring-inset ring-accented outline-primary/25 transition-colors focus-visible:outline-3 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-75"
      v-bind="selectAttrs"
    >
      <option
        v-for="item in items"
        :key="item.value"
        :value="item.value"
      >
        {{ item.label }}
      </option>
    </select>
    <span
      class="i-lucide-chevron-down pointer-events-none absolute end-2.5 size-5 text-dimmed"
      aria-hidden="true"
    />
  </div>
</template>

<script setup lang="ts" generic="T extends string">
import { computed, useAttrs } from 'vue';
import { useFormFieldControl } from './formField';

/** A choice of a few (#309): a native `<select>`. */

defineOptions({ inheritAttrs: false });

defineProps<{ items: readonly { label: string; value: T }[] }>();
const model = defineModel<T>({ required: true });

const attrs = useAttrs();
const selectAttrs = computed(() => {
  const { class: _, ...rest } = attrs;
  return rest;
});

const { id, describedBy } = useFormFieldControl();
</script>
