<template>
  <!-- A checkbox laid over its track: it takes the clicks, keys and focus,
       and the track and thumb draw it. Nuxt UI's `USwitch` look, md. -->
  <span class="relative inline-flex h-5 shrink-0 items-center">
    <input
      :id="id"
      v-model="model"
      type="checkbox"
      role="switch"
      :disabled="disabled"
      :aria-describedby="describedBy"
      class="peer absolute inset-0 z-1 m-0 cursor-pointer appearance-none rounded-full outline-none disabled:cursor-not-allowed"
      v-bind="$attrs"
    />
    <span
      class="inline-flex w-9 shrink-0 items-center rounded-full border-2 border-transparent bg-accented outline-primary/25 transition-[background] duration-200 ease-out peer-checked:bg-primary peer-focus-visible:outline-3 peer-disabled:opacity-75 peer-checked:[&>span]:translate-x-4"
      aria-hidden="true"
    >
      <span
        class="pointer-events-none size-4 rounded-full bg-default shadow-lg transition-transform duration-200 ease-out motion-reduce:transition-none"
      />
    </span>
  </span>
</template>

<script setup lang="ts">
import { useFormFieldControl } from './formField';

/** An on/off setting (#309): `<input type="checkbox" role="switch">`. */

defineOptions({ inheritAttrs: false });
defineProps<{ disabled?: boolean }>();
const model = defineModel<boolean>({ default: false });

const { id, describedBy } = useFormFieldControl();
</script>
