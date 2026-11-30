<template>
  <AppButton
    icon="i-lucide-search"
    aria-label="Search commands"
    title="Search commands"
    aria-haspopup="dialog"
    :aria-expanded="open"
    class="sm:fixed sm:top-[calc(0.5rem+env(safe-area-inset-top))] sm:left-1/2 sm:-translate-x-1/2 max-sm:px-3"
    color="neutral"
    variant="subtle"
    @click="
      () => {
        open = true;
      }
    "
  >
    <!-- In the middle of the top row; on phones, in the row after On-deck,
         without the key hint (#240). -->
    <template #trailing>
      <AppKbd
        value="/"
        class="max-sm:hidden"
      />
    </template>
  </AppButton>

  <!-- Not modal: an outside press or Escape closes it. Closing after a
       command mustn't send focus back to the search button, or the window
       the command opened would see focus leave and close. -->
  <AppDialog
    v-model:open="open"
    title="Search commands"
    :modal="false"
    :return-focus="false"
    :ui="{ content: 'top-2 bottom-auto' }"
  >
    <template #content>
      <div
        ref="content"
        class="contents"
      >
        <!-- A shorter list, so the board shows below it (#235). -->
        <AppCombobox
          v-model:search-term="searchTerm"
          label="Search commands"
          :groups="groups"
          :ui="{ list: 'max-h-[min(22rem,50svh)]' }"
          @select="open = false"
        />
      </div>
      <!-- A picked command runs and the palette gets out of its way, so a
           window it opens (like Add Card) isn't left stacked under it. -->
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppKbd from '~/components/shared/AppKbd';
import AppDialog from '~/components/shared/AppDialog.vue';
import {
  computed,
  defineAsyncComponent,
  ref,
  useTemplateRef,
  watch,
} from 'vue';
import { useShortcuts } from '~/composables/useShortcuts';
import { useWidgetRegistry } from '~/features/widgets';
import { whenIdle } from '~/utils/whenIdle';

// The palette loads when the browser is idle or on first open, so it stays
// out of the startup bundle.
const loadPalette = () => import('~/components/shared/AppCombobox.vue');
const AppCombobox = defineAsyncComponent(loadPalette);
whenIdle(() => void loadPalette());

const open = defineModel<boolean>('open');

useShortcuts({
  '/': () => {
    open.value = true;
  },
});

const registry = useWidgetRegistry();
const groups = computed(() => registry.paletteGroups);

const searchTerm = ref('');

// An async component's `$el` can be a comment until it loads, so the focus
// check tests against this wrapper (`display: contents`, so layout is
// unchanged).
const content = useTemplateRef('content');

// Let go of focus as soon as the palette starts closing (#230). Its search box
// stays on screen while it animates out, and a press on the board doesn't take
// focus, so the next "/" went into the box (shortcuts ignore inputs) instead
// of opening the palette again.
watch(open, (isOpen) => {
  // A fresh search each time (#307), however it closed: the window's own
  // `update:open` only comes when it closes itself, not after a command.
  // On opening, so the list doesn't refill while it fades out.
  if (isOpen) searchTerm.value = '';
  const active = document.activeElement;
  if (
    !isOpen &&
    active instanceof HTMLElement &&
    content.value?.contains(active)
  )
    active.blur();
});
</script>
