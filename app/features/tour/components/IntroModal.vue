<template>
  <AppDialog
    v-model:open="open"
    :ui="{
      title: 'flex items-center gap-2',
      body: 'flex flex-col gap-3',
      footer: 'flex flex-row justify-between',
    }"
    :close="false"
  >
    <template #title>
      <AppIcon
        name="i-lucide-flame"
        class="size-5 text-primary"
      />
      Welcome to MTG Harmony
    </template>

    <template #body>
      <p>
        Play
        <a
          :href="DISCORD_URL"
          target="_blank"
          rel="noopener noreferrer"
          class="text-primary underline"
          >Discord, Lord of Disharmony</a
        >
        without drawing tons of tokens.
      </p>
    </template>

    <template #footer>
      <AppButton
        color="neutral"
        variant="ghost"
        @click="open = false"
      >
        Skip
      </AppButton>
      <!-- Focus starts here, not on the link above (#110). -->
      <AppButton
        icon="i-lucide-graduation-cap"
        autofocus
        :disabled="!online"
        :title="online ? undefined : TOUR_OFFLINE_MESSAGE"
        @click="tour.start()"
      >
        Take the tour
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { useEventListener, useOnline } from '@vueuse/core';
import { computed } from 'vue';
import AppButton from '~/components/shared/AppButton.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import AppIcon from '~/components/shared/AppIcon';
import type { FirstInput } from '~/composables/pointerSmoothing';
import { useSettingsStore } from '~/stores/settings';
import { TOUR_OFFLINE_MESSAGE, useTourStore } from '..';

const DISCORD_URL =
  'https://scryfall.com/card/sld/798/discord-lord-of-disharmony';

const tour = useTourStore();
const settings = useSettingsStore();
const online = useOnline();

/**
 * The first press or key while the intro is up picks the easing for a
 * first-time visitor (#111). The settings store ignores it once settings are
 * saved. Listens on the document, as the dialog is modal: a press outside it
 * counts too.
 */
const stops = [
  useEventListener(
    document,
    'pointerdown',
    (event: PointerEvent) => {
      const type = event.pointerType;
      choose(type === 'touch' || type === 'pen' ? type : 'mouse');
    },
    { capture: true },
  ),
  useEventListener(document, 'keydown', () => choose('keyboard'), {
    capture: true,
  }),
];

function choose(input: FirstInput) {
  if (!tour.introOpen) return;
  settings.chooseEasingFor(input);
  stops.forEach((stop) => stop());
}

/**
 * Open while the store says so. Closed any way but Take the tour (Skip,
 * Escape, a press outside), it counts as seen (#110).
 */
const open = computed({
  get: () => tour.introOpen,
  set: (value) => {
    if (value) tour.introOpen = true;
    else if (tour.introOpen) tour.markSeen();
  },
});
</script>
