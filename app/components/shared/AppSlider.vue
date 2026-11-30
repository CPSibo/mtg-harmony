<template>
  <!-- `--fill` paints the track up to the thumb; forms.css draws the rest. -->
  <input
    :id="id"
    v-model.number="model"
    type="range"
    :min="min"
    :max="max"
    :step="step"
    :aria-describedby="describedBy"
    class="app-slider"
    :style="{ '--fill': `${fill}%` }"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useFormFieldControl } from './formField';

/** A value in a range (#309): `<input type="range">`, as `USlider` looked. */

const props = withDefaults(
  defineProps<{ min?: number; max?: number; step?: number }>(),
  { min: 0, max: 100, step: 1 },
);
const model = defineModel<number>({ required: true });

const fill = computed(() =>
  props.max > props.min
    ? ((model.value - props.min) / (props.max - props.min)) * 100
    : 0,
);

const { id, describedBy } = useFormFieldControl();
</script>
