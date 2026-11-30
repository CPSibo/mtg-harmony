<template>
  <AppDialog
    v-model:open="open"
    :fullscreen="smallScreen"
    :ui="{
      title: 'flex items-center gap-2',
      body: 'flex flex-col gap-6',
      content: smallScreen ? '' : 'max-w-[max(50svw,40rem)] min-h-[50svh]',
    }"
    description="Settings are automatically saved to this device"
  >
    <template #title>
      <AppIcon
        name="i-lucide-settings"
        class="size-5"
      />
      Settings
    </template>

    <template #body>
      <DefineGeneral>
        <AppFormField
          label="Keep screen awake"
          :description="wakeLockDescription"
        >
          <AppSwitch
            v-model="wakeLockEnabled"
            :disabled="!wakeLockSupported"
          />
        </AppFormField>

        <AppFormField
          label="Show card images"
          description="Turn off to save mobile data"
        >
          <AppSwitch v-model="imagesEnabled" />
        </AppFormField>
      </DefineGeneral>

      <DefineOnDeck>
        <AppFormField
          label="Prefetch card count"
          description="How many cards to queue up in advance. Higher values feel more responsive but use more data"
        >
          <AppInputNumber
            v-model="fetchCardCount"
            :min="minQueuedCardCount"
            :max="MAX_QUEUE_SIZE"
          />
        </AppFormField>

        <AppFormField
          label="Minimum queued cards"
          description="Automatically fetches more card data once the queue drops below this number"
        >
          <AppInputNumber
            v-model="minQueuedCardCount"
            :min="1"
            :max="fetchCardCount"
          />
        </AppFormField>

        <AppFormField
          label="Preload card image"
          description="Fetches next card's image early. Uses more data but makes app feel snappier"
        >
          <AppSwitch v-model="preloadImagesEnabled" />
        </AppFormField>
      </DefineOnDeck>

      <DefineField>
        <AppFormField
          label="Grid snapping"
          description="Snap cards to a grid of the given size. 0 to disable"
        >
          <AppInputNumber
            v-model="snapScale"
            :min="0"
          />
        </AppFormField>

        <AppFormField
          label="Arrange new cards"
          description="Put cards cast or added in their row of the view: creatures at the top, lands at the bottom, everything else between"
        >
          <AppSwitch v-model="arrangeNewCards" />
        </AppFormField>

        <AppFormField
          label="Space, Space to arrange"
          description="Press Space twice to Smart arrange every card and zoom to fit"
        >
          <AppSwitch v-model="arrangeShortcutEnabled" />
        </AppFormField>

        <AppFormField
          label="Pointer smoothing"
          description="Eases dragging and panning. May make the app feel better if you have a high refresh rate screen. Probably feels worse for touch devices. 0 to disable."
        >
          <div class="flex items-center gap-3">
            <AppSlider
              v-model="pointerSmoothing"
              :min="0"
              :max="MAX_POINTER_EASE_MS"
              :step="5"
              class="flex-1"
            />
            <span class="w-12 text-right text-sm tabular-nums">
              {{ pointerSmoothing ? `${pointerSmoothing} ms` : 'Off' }}
            </span>
          </div>
        </AppFormField>

        <AppFormField
          label="Attach menu delay"
          description="How long to hold a dragged card over another before the attach and put-under menu opens."
        >
          <div class="flex items-center gap-3">
            <AppSlider
              v-model="dragMenuDelay"
              :min="MIN_DRAG_MENU_DELAY_MS"
              :max="MAX_DRAG_MENU_DELAY_MS"
              :step="250"
              class="flex-1"
            />
            <span class="w-12 text-right text-sm tabular-nums">
              {{ (dragMenuDelay / 1000).toFixed(2).replace(/0$/, '') }} s
            </span>
          </div>
        </AppFormField>
      </DefineField>

      <DefineStyle>
        <SettingsSection
          title="Board"
          :level="sectionLevel"
        >
          <AppFormField
            label="Board background"
            description="A lattice of medallions in your colors, in place of the grid lines. Snapping still works"
          >
            <AppSwitch v-model="boardBackgroundEnabled" />
          </AppFormField>

          <AppFormField
            label="Background colors"
            description="Pick any colors, or none for a neutral board"
          >
            <SettingsBoardColorPicker />
          </AppFormField>

          <AppFormField
            label="Match the board"
            description="Show the colors of the cards on the board, changing as cards enter and leave"
          >
            <AppSwitch
              v-model="boardColorsAuto"
              :disabled="!boardBackgroundEnabled"
            />
          </AppFormField>

          <AppFormField
            label="Emblem style"
            description="How each color's emblem is drawn"
          >
            <SettingsEmblemStylePicker />
          </AppFormField>

          <AppFormField
            label="Color wash"
            description="Soft glows of your colors across the board"
          >
            <AppSwitch
              v-model="boardSpotlightsEnabled"
              :disabled="!boardBackgroundEnabled || !shownBoardColors.length"
            />
          </AppFormField>

          <AppFormField
            label="Card outline"
            description="Show an outline around cards on the board, which lights up on hover"
          >
            <AppSwitch v-model="cardOutlineEnabled" />
          </AppFormField>
        </SettingsSection>

        <SettingsSection
          title="Animation"
          :level="sectionLevel"
        >
          <AppFormField
            label="Cast flight"
            description="How a cast card flies from On-deck or Add Card onto the board"
          >
            <AppSelect
              v-model="castFlight"
              :items="flightItems"
              class="w-48"
            />
          </AppFormField>

          <AppFormField
            label="Landing effect"
            description="Marks where a cast card lands"
          >
            <AppSelect
              v-model="castLanding"
              :items="landingItems"
              class="w-48"
            />
          </AppFormField>

          <AppFormField
            label="Flight time"
            description="How long the flight takes"
          >
            <div class="flex items-center gap-3">
              <AppSlider
                v-model="castDuration"
                :min="MIN_CAST_DURATION_MS"
                :max="MAX_CAST_DURATION_MS"
                :step="50"
                class="flex-1"
              />
              <span class="w-14 text-right text-sm tabular-nums">
                {{ castDuration }} ms
              </span>
            </div>
          </AppFormField>

          <AppFormField
            label="Card action flourish"
            description="A small effect when you attach, copy, meld, remove or lock a card, add a counter or create a token"
          >
            <AppSwitch v-model="attachFlareEnabled" />
          </AppFormField>
        </SettingsSection>
      </DefineStyle>

      <!-- Below md the tab labels get cut off, so every tab is shown in one scrolling page. Each tab's heading is a
           filled band, so it stands apart from the small section headings inside it. -->
      <div
        v-if="smallScreen"
        class="flex w-full max-w-[25em] flex-col gap-12 self-center"
      >
        <section
          v-for="item in items"
          :key="item.slot"
          class="flex flex-col gap-6"
          :aria-labelledby="`settings-${item.slot}`"
        >
          <h3
            :id="`settings-${item.slot}`"
            class="flex items-center gap-2 rounded-lg bg-elevated px-3 py-2 text-lg font-semibold"
          >
            <AppIcon
              :name="item.icon"
              class="size-5 text-primary"
            />
            {{ item.label }}
          </h3>
          <component :is="item.reuse" />
        </section>
      </div>
      <AppTabs
        v-else
        :items="items"
        class="w-full"
        content-class="mt-4 flex flex-col gap-6 self-center max-w-[25em]"
      >
        <template
          v-for="item in items"
          :key="item.slot"
          #[item.slot]
        >
          <component :is="item.reuse" />
        </template>
      </AppTabs>
    </template>

    <template #footer>
      <!-- Selectable, so it can be copied into a bug report (#168). -->
      <p class="w-full text-center text-xs text-muted select-text">
        MTG Harmony {{ APP_VERSION }}
      </p>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppFormField from '~/components/shared/AppFormField.vue';
import SettingsBoardColorPicker from '~/components/settings/BoardColorPicker.vue';
import { useBoardColors } from '~/features/boardBackground/useBoardColors';
import SettingsEmblemStylePicker from '~/components/settings/EmblemStylePicker.vue';
import SettingsSection from '~/components/settings/SettingsSection.vue';
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import AppIcon from '~/components/shared/AppIcon';
import AppInputNumber from '~/components/shared/AppInputNumber.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import AppSelect from '~/components/shared/AppSelect.vue';
import AppSlider from '~/components/shared/AppSlider.vue';
import { MAX_POINTER_EASE_MS } from '~/composables/pointerSmoothing';
import AppSwitch from '~/components/shared/AppSwitch.vue';
import AppTabs from '~/components/shared/AppTabs.vue';
import { MAX_QUEUE_SIZE, useSettingsStore } from '~/stores/settings';
import { APP_VERSION } from '~/utils/appVersion';
import { wakeLockStatus } from '~/composables/useKeepScreenAwake';
import { computed } from 'vue';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { createReusableTemplate, useSupported } from '@vueuse/core';
import { storeToRefs } from 'pinia';
import {
  MAX_DRAG_MENU_DELAY_MS,
  MIN_DRAG_MENU_DELAY_MS,
  useBattlefieldStore,
} from '~/features/battlefield';
import {
  MAX_CAST_DURATION_MS,
  MIN_CAST_DURATION_MS,
} from '~/features/castAnimation';

const open = defineModel<boolean>('open', { default: false });

const settingsStore = useSettingsStore();
const smallScreen = useSmallScreen();
// In the one-page layout the tabs become h3s, so their sections sit a level below.
const sectionLevel = computed(() => (smallScreen.value ? 'h4' : 'h3'));
const {
  wakeLockEnabled,
  imagesEnabled,
  cardOutlineEnabled,
  pointerSmoothing,
  dragMenuDelay,
  castFlight,
  castLanding,
  castDuration,
  attachFlareEnabled,
  fetchCardCount,
  minQueuedCardCount,
  preloadImagesEnabled,
  arrangeNewCards,
  arrangeShortcutEnabled,
  boardBackgroundEnabled,
  boardColorsAuto,
  boardSpotlightsEnabled,
} = storeToRefs(settingsStore);
const shownBoardColors = useBoardColors();

const flightItems = [
  { label: 'Off', value: 'off' },
  { label: 'Tilt and fly', value: 'tilt' },
  { label: 'Arc', value: 'arc' },
];

const landingItems = [
  { label: 'None', value: 'none' },
  { label: 'Sparkle burst', value: 'sparkle' },
  { label: 'Ripple rings', value: 'ring' },
  { label: 'Sparkles and ripple', value: 'sparkleRing' },
];

// The Wake Lock API needs a secure context (HTTPS or localhost).
const wakeLockSupported = useSupported(
  () => typeof navigator !== 'undefined' && 'wakeLock' in navigator,
);
// Says when the browser hasn't granted the lock, so it isn't a silent no-op (#174).
const wakeLockDescription = computed(() => {
  if (!wakeLockSupported.value) return 'Not available in this browser';
  if (wakeLockEnabled.value && wakeLockStatus.value === 'waiting')
    return "The browser hasn't allowed it yet. It tries again on your next tap";
  return 'Turn off to allow the device to sleep as normal';
});

const battlefieldStore = useBattlefieldStore();
const { snapScale } = storeToRefs(battlefieldStore);

// Each section is written once and shown either in a tab or in the flat small-screen layout.
const [DefineGeneral, ReuseGeneral] = createReusableTemplate();
const [DefineOnDeck, ReuseOnDeck] = createReusableTemplate();
const [DefineField, ReuseField] = createReusableTemplate();
const [DefineStyle, ReuseStyle] = createReusableTemplate();

const items = [
  {
    label: 'General',
    icon: 'i-lucide-sliders-horizontal',
    slot: 'general',
    reuse: ReuseGeneral,
  },
  {
    label: 'On-deck',
    icon: 'i-lucide-scan-search',
    slot: 'on-deck',
    reuse: ReuseOnDeck,
  },
  {
    label: 'Field',
    icon: 'i-lucide-layout-grid',
    slot: 'field',
    reuse: ReuseField,
  },
  {
    label: 'Style',
    icon: 'i-lucide-palette',
    slot: 'style',
    reuse: ReuseStyle,
  },
];
</script>
