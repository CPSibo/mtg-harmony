<template>
  <AppMenu
    ref="menu"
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
      data-tour="menu-button"
    />
  </AppMenu>
</template>

<script setup lang="ts">
import { useEventLogStore } from '~/features/eventLog';
import { devToolsOpen } from '~/features/devTools/state';
import AppButton from '~/components/shared/AppButton.vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import { appMenu } from '~/components/layout/appMenu';
import { TOUR_OFFLINE_MESSAGE, useTourStore } from '~/features/tour';
import { useFullscreen, useOnline } from '@vueuse/core';
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from 'vue';

const eventLog = useEventLogStore();
const tour = useTourStore();
const fullscreen = useFullscreen();
const online = useOnline();

// The tour opens it to point at its items (#110).
const menu = useTemplateRef('menu');
onMounted(() => {
  appMenu.value = {
    open: () => void menu.value?.open(),
    close: () => menu.value?.close(false),
    isOpen: () => !!menu.value?.isOpen(),
  };
});
onBeforeUnmount(() => (appMenu.value = null));

// Rebuilt only when fullscreen toggles (its icon) or the connection comes
// and goes (Tour); nothing else in it changes, so it isn't a deep ref.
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
    // Disabled offline: its demo card comes from Scryfall (#110).
    {
      label: 'Tour',
      icon: 'i-lucide-graduation-cap',
      disabled: !online.value,
      title: online.value ? undefined : TOUR_OFFLINE_MESSAGE,
      onSelect: () => tour.start(),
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
