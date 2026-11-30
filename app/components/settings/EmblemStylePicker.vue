<template>
  <AppButton
    color="neutral"
    variant="outline"
    trailing-icon="i-lucide-chevron-right"
    :label="emblemStyleName(settings.boardEmblemStyle)"
    :disabled="!settings.boardBackgroundEnabled"
    aria-haspopup="dialog"
    @click="open = true"
  />

  <AppDialog
    v-model:open="open"
    title="Emblem style"
    :fullscreen="smallScreen"
    description="How the board background draws each color's emblem"
    :ui="{ content: 'sm:max-w-3xl' }"
  >
    <template #body>
      <div
        role="radiogroup"
        aria-label="Emblem style"
        class="flex flex-col gap-2"
      >
        <button
          v-for="style in rows"
          :key="style.id"
          type="button"
          role="radio"
          :aria-checked="style.id === settings.boardEmblemStyle"
          class="emblem-style flex w-full flex-col gap-2 rounded-md border border-default bg-elevated p-3 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
          @click="pick(style.id)"
        >
          <span class="flex items-center gap-2 font-semibold text-highlighted">
            {{ style.name }}
            <AppIcon
              v-if="style.id === settings.boardEmblemStyle"
              name="i-lucide-check"
              class="size-4 text-primary"
            />
          </span>
          <span class="grid w-full grid-cols-6 gap-2 sm:gap-3">
            <template
              v-for="preview in style.previews"
              :key="preview.key"
            >
              <img
                v-if="preview.src"
                :src="preview.src"
                alt=""
                class="aspect-square w-full"
              />
              <span
                v-else
                class="aspect-square w-full"
              />
            </template>
          </span>
        </button>
      </div>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppIcon from '~/components/shared/AppIcon';
import AppDialog from '~/components/shared/AppDialog.vue';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { computed, ref, watch } from 'vue';
import {
  BOARD_COLORS,
  DARK_PALETTE,
  EMBLEM_STYLES,
  emblemPreview,
  emblemStyleName,
  loadEmblemStyles,
  svgDataUri,
  type EmblemStyle,
} from '~/features/boardBackground';
import { useSettingsStore } from '~/stores/settings';

/**
 * The board background's emblem style (#250): a button naming the style,
 * which opens a list of every style with its six emblems. Picking one closes
 * the list.
 */
const smallScreen = useSmallScreen();
const settings = useSettingsStore();
const open = ref(false);

// The board loads only the style it shows (#325); the list previews them
// all, so it loads the rest as it opens.
const loaded = ref(false);
watch(open, async (isOpen) => {
  if (!isOpen || loaded.value) return;
  await loadEmblemStyles();
  loaded.value = true;
});

// Drawn only while the list is open. The previews keep their place, blank,
// until their styles have loaded.
const rows = computed(() => {
  if (!open.value) return [];
  return EMBLEM_STYLES.map(({ id, name }) => ({
    id,
    name,
    previews: BOARD_COLORS.map((key) => ({
      key,
      src: loaded.value
        ? svgDataUri(emblemPreview(id, key, DARK_PALETTE))
        : null,
    })),
  }));
});

function pick(style: EmblemStyle) {
  settings.setBoardEmblemStyle(style);
  open.value = false;
}
</script>

<style scoped>
.emblem-style[aria-checked='true'] {
  border-color: var(--ui-primary);
}
</style>
