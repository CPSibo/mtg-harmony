<template>
  <!-- Nuxt UI's `UPagination`: first, previous, the pages around this one,
       next and last; this page solid, the rest outlined. -->
  <nav aria-label="Pagination">
    <ul class="flex items-center gap-1">
      <li
        v-for="step in [STEPS[0], STEPS[1]]"
        :key="step.label"
      >
        <AppButton
          :icon="step.icon"
          :aria-label="step.label"
          color="neutral"
          variant="outline"
          :disabled="disabled || page <= 1"
          @click="page = step.to(page, pageCount)"
        />
      </li>
      <li
        v-for="n in pages"
        :key="n"
      >
        <AppButton
          :color="n === page ? 'primary' : 'neutral'"
          :variant="n === page ? 'solid' : 'outline'"
          :aria-current="n === page ? 'page' : undefined"
          :aria-label="`Page ${n}`"
          :disabled="disabled"
          @click="page = n"
        >
          <span class="min-w-5 text-center">{{ n }}</span>
        </AppButton>
      </li>
      <li
        v-for="step in [STEPS[2], STEPS[3]]"
        :key="step.label"
      >
        <AppButton
          :icon="step.icon"
          :aria-label="step.label"
          color="neutral"
          variant="outline"
          :disabled="disabled || page >= pageCount"
          @click="page = step.to(page, pageCount)"
        />
      </li>
    </ul>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import AppButton from '~/components/shared/AppButton.vue';
import { pageRange } from './pagination';

/** Page buttons (#309), the current one marked with `aria-current`. */

const props = defineProps<{
  total: number;
  itemsPerPage: number;
  disabled?: boolean;
}>();

const page = defineModel<number>('page', { default: 1 });

const pageCount = computed(() =>
  Math.max(1, Math.ceil(props.total / props.itemsPerPage)),
);
const pages = computed(() => pageRange(page.value, pageCount.value));

interface Step {
  label: string;
  icon: string;
  /** The page it goes to, from this one. */
  to: (page: number, count: number) => number;
}

const STEPS: readonly [Step, Step, Step, Step] = [
  { label: 'First page', icon: 'i-lucide-chevrons-left', to: () => 1 },
  {
    label: 'Previous page',
    icon: 'i-lucide-chevron-left',
    to: (p: number) => p - 1,
  },
  {
    label: 'Next page',
    icon: 'i-lucide-chevron-right',
    to: (p: number) => p + 1,
  },
  {
    label: 'Last page',
    icon: 'i-lucide-chevrons-right',
    to: (_: number, count: number) => count,
  },
];
</script>
