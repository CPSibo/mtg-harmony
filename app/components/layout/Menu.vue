<template>
  <AppMenu
    :groups="groups"
    :heading="{
      label: 'MTG Harmony',
      icon: 'i-lucide-flame',
      color: 'primary',
    }"
    size="xl"
  >
    <AppButton
      icon="i-lucide-menu"
      variant="solid"
      color="info"
      size="xl"
      title="Open menu"
    />
  </AppMenu>
</template>

<script setup lang="ts">
import { useEventLogStore } from '~/features/eventLog';
import { devToolsOpen } from '~/features/devTools/state';
import AppButton from '~/components/shared/AppButton.vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import { useFullscreen } from '@vueuse/core';
import { computed } from 'vue';

const eventLog = useEventLogStore();
const fullscreen = useFullscreen();
// Rebuilt only when fullscreen toggles (its icon); nothing else in it changes,
// so it isn't a deep ref.
const groups = computed<AppMenuItem[][]>(() => [
  [
    {
      label: 'Settings',
      icon: 'i-lucide-settings',
      color: 'primary',
      onSelect: () => emit('openSettingsRequested'),
    },
    {
      label: 'Event log',
      icon: 'i-lucide-scroll-text',
      onSelect: () => eventLog.openWindow(),
    },
    {
      label: 'Fullscreen',
      icon: fullscreen.isFullscreen.value
        ? 'i-lucide-shrink'
        : 'i-lucide-expand',
      onSelect: () => fullscreen.toggle(),
    },
    // Only in builds not from main (#268).
    ...(__DEV_TOOLS__
      ? [
          {
            label: 'Dev tools',
            icon: 'i-lucide-wrench',
            onSelect: () => (devToolsOpen.value = true),
          },
        ]
      : []),
  ],
  [
    {
      label: 'Clear board',
      icon: 'i-lucide-brush-cleaning',
      color: 'warning',
      onSelect: () => emit('clearBoardRequested'),
    },
    {
      label: 'New game',
      icon: 'i-lucide-flag',
      color: 'warning',
      onSelect: () => emit('newGameRequested'),
    },
    {
      label: 'Reset app',
      icon: 'i-lucide-trash',
      color: 'error',
      onSelect: () => emit('resetAllRequested'),
    },
  ],
  [
    {
      label: 'About',
      icon: 'i-lucide-info',
      onSelect: () => emit('openAboutRequested'),
    },
    {
      label: 'Feedback',
      icon: 'i-lucide-bug',
      href: 'https://github.com/cpsibo/mtg-harmony/issues',
    },
  ],
]);

const emit = defineEmits<{
  openSettingsRequested: [];
  openAboutRequested: [];
  clearBoardRequested: [];
  newGameRequested: [];
  resetAllRequested: [];
}>();
</script>
