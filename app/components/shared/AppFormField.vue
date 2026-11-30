<template>
  <!-- Nuxt UI's `UFormField` layout: the label, its description, then the
       control. -->
  <div class="text-sm">
    <div class="flex content-center items-center justify-between gap-1">
      <component
        :is="controls ? 'label' : 'span'"
        :for="controls ? id : undefined"
        class="block font-medium text-default"
      >
        {{ label }}
      </component>
    </div>
    <p
      v-if="description"
      :id="descriptionId"
      class="text-muted"
    >
      {{ description }}
    </p>
    <div class="relative mt-1">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { provide, ref, useId } from 'vue';
import { formFieldKey } from './formField';

/**
 * A labeled setting (#309). The control inside it, an `AppSwitch`,
 * `AppInputNumber`, `AppSelect` or `AppSlider`, takes its id and description
 * from here, so the label names it. Anything else (a picker of buttons) gets
 * a plain heading.
 */

const props = defineProps<{ label: string; description?: string }>();

const id = useId();
const descriptionId = props.description ? useId() : undefined;
const controls = ref(0);

provide(formFieldKey, { id, descriptionId, controls });
</script>
