<template>
  <main class="w-svw h-svh min-h-0">
    <div class="h-full w-full">
      <PlayAreaBoard />
    </div>

    <GlobalButtons
      @open-settings-requested="openSettings"
      @open-about-requested="aboutOpen = true"
      @clear-board-requested="showConfirmClearBoard = true"
      @new-game-requested="showConfirmNewGame = true"
      @reset-all-requested="showConfirmResetAppData = true"
    />

    <ClearBoardModal v-model:open="showConfirmClearBoard" />
    <NewGameModal v-model:open="showConfirmNewGame" />
    <ResetAppDataModal v-model:open="showConfirmResetAppData" />

    <AddCardWidgetComponent />
    <!-- Loaded the first time they open, then kept for their close animation. -->
    <AddCardWindow v-if="addCardLoaded" />

    <EventLogWidgetComponent />
    <EventLogWindow v-if="eventLogLoaded" />
    <NewGamePrompt />

    <!-- Loaded the first time they open. -->
    <SettingsModal
      v-if="settingsLoaded"
      v-model:open="settingsOpen"
    />
    <AboutModal
      v-if="aboutLoaded"
      v-model:open="aboutOpen"
    />

    <!-- The intro on a first visit, and the tour (#110): loaded when they open. -->
    <IntroModal v-if="introLoaded" />
    <TourOverlay v-if="tour.running" />

    <DevToolbox v-if="DevToolbox && devToolsLoaded" />
  </main>
  <AppToaster />
</template>

<script setup lang="ts">
import { useToast } from '~/composables/useToast';
import { useEventListener, useFullscreen, useOnline } from '@vueuse/core';
import { computed, defineAsyncComponent, onMounted, ref } from 'vue';
import GlobalButtons from '~/components/layout/GlobalButtons.vue';
import AppToaster from '~/components/shared/AppToaster.vue';
import PlayAreaBoard from '~/components/playArea/Board.vue';
import {
  flushSaves,
  onSaveError,
  removeRetiredStorage,
} from '~/composables/useLocalStorage';
import { useKeepScreenAwake } from '~/composables/useKeepScreenAwake';
import { AddCardWidgetComponent, useAddCard } from '~/features/addCard';
import {
  EventLogWidgetComponent,
  NewGamePrompt,
  useEventLogStore,
} from '~/features/eventLog';
import { useBattlefieldStore } from '~/features/battlefield';
import { devToolsOpen } from '~/features/devTools/state';
import { useTourStore } from '~/features/tour';
import { useWidget } from '~/features/widgets';
import { useInputModeStore } from '~/stores/inputMode';
import { useUpdateCheck } from '~/pwa/updateCheck';

// The Add Card and event log windows (with export and the archive) load the
// first time they open, so they stay out of the startup bundle (#102).
const AddCardWindow = defineAsyncComponent(
  () => import('~/features/addCard/components/AddCardWindow.vue'),
);
const EventLogWindow = defineAsyncComponent(
  () => import('~/features/eventLog/components/EventLogWindow.vue'),
);
// The dev toolbox (#268): `__DEV_TOOLS__` is false in builds from main, so
// they drop it entirely. Elsewhere it loads the first time it opens.
const DevToolbox = __DEV_TOOLS__
  ? defineAsyncComponent(
      () => import('~/features/devTools/components/DevToolbox.vue'),
    )
  : null;
const devToolsLoaded = computed(
  (was: boolean | undefined) => !!was || devToolsOpen.value,
);
const addCard = useAddCard();
const log = useEventLogStore();
const battlefield = useBattlefieldStore();
// True from the first open on (a computed gets its previous value).
const addCardLoaded = computed(
  (was: boolean | undefined) => !!was || addCard.addCardWindowIsOpen,
);
const eventLogLoaded = computed(
  (was: boolean | undefined) => !!was || log.windowIsOpen,
);

const ClearBoardModal = defineAsyncComponent(
  () => import('~/components/shared/ClearBoardModal.vue'),
);
const NewGameModal = defineAsyncComponent(
  () => import('~/components/shared/NewGameModal.vue'),
);
const ResetAppDataModal = defineAsyncComponent(
  () => import('~/components/shared/ResetAppDataModal.vue'),
);
const AboutModal = defineAsyncComponent(
  () => import('~/components/about/AboutModal.vue'),
);
const SettingsModal = defineAsyncComponent(
  () => import('~/components/settings/SettingsModal.vue'),
);
const IntroModal = defineAsyncComponent(
  () => import('~/features/tour/components/IntroModal.vue'),
);
const TourOverlay = defineAsyncComponent(
  () => import('~/features/tour/components/TourOverlay.vue'),
);

const tour = useTourStore();
const online = useOnline();
// Kept once loaded, for its close animation.
const introLoaded = computed(
  (was: boolean | undefined) => !!was || tour.introOpen,
);

onMounted(removeRetiredStorage);

// Saves are debounced, so write the last change before the page goes away.
// Mobile browsers may kill a hidden tab without firing pagehide.
useEventListener(window, 'pagehide', flushSaves);
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSaves();
});

const toast = useToast();
onSaveError(() =>
  toast.add({
    title: 'Could not save',
    description:
      'Your browser storage is full or blocked. Changes may be lost on reload.',
    color: 'error',
    icon: 'i-lucide-triangle-alert',
  }),
);

const settingsOpen = ref(false);
const aboutOpen = ref(false);
const settingsLoaded = computed(
  (was: boolean | undefined) => !!was || settingsOpen.value,
);
const aboutLoaded = computed(
  (was: boolean | undefined) => !!was || aboutOpen.value,
);

function openSettings() {
  settingsOpen.value = true;
}

const showConfirmClearBoard = ref(false);
const showConfirmNewGame = ref(false);
const showConfirmResetAppData = ref(false);

const fullscreen = useFullscreen();

// The menu's actions in the palette too (#218).
useWidget({
  id: 'app',
  label: 'App',
  icon: 'i-lucide-flame',
  order: 80,
  hideWithSelection: true,
  commands: [
    {
      id: 'app.clearBoard',
      label: 'Clear board',
      icon: 'i-lucide-brush-cleaning',
      enabled: () => battlefield.stacks.length > 0,
      execute: () => (showConfirmClearBoard.value = true),
    },
    {
      id: 'app.newGame',
      label: 'New game',
      icon: 'i-lucide-flag',
      execute: () => (showConfirmNewGame.value = true),
    },
    {
      id: 'app.settings',
      label: 'Settings',
      icon: 'i-lucide-settings',
      execute: openSettings,
    },
    {
      id: 'app.fullscreen',
      label: 'Turn fullscreen on or off',
      icon: 'i-lucide-expand',
      toast: () => `Fullscreen ${fullscreen.isFullscreen.value ? 'off' : 'on'}`,
      execute: () => void fullscreen.toggle(),
    },
    {
      id: 'app.tour',
      label: 'Take the tour',
      icon: 'i-lucide-graduation-cap',
      // Its demo card comes from Scryfall (#110).
      enabled: () => online.value && !tour.running,
      execute: () => tour.start(),
    },
    {
      id: 'app.about',
      label: 'About',
      icon: 'i-lucide-info',
      execute: () => (aboutOpen.value = true),
    },
    ...(__DEV_TOOLS__
      ? [
          {
            id: 'app.devTools',
            label: 'Dev tools',
            icon: 'i-lucide-wrench',
            execute: () => (devToolsOpen.value = true),
          },
        ]
      : []),
  ],
});

// Load the store globally, so the values get set.
useInputModeStore();

useKeepScreenAwake();
useUpdateCheck();
</script>
