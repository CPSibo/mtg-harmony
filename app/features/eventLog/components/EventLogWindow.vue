<template>
  <AppDialog
    v-model:open="log.windowIsOpen"
    :fullscreen="smallScreen"
    title="Event log"
    description="What happened this game and before, newest first"
    :ui="{ body: 'flex flex-col gap-3' }"
  >
    <template #body>
      <div class="flex flex-wrap gap-2">
        <AppInput
          v-model="name"
          icon="i-lucide-search"
          placeholder="Card name"
          aria-label="Filter by card name"
          class="grow"
        />
        <!-- A checklist in a menu (#309), in place of a multiple select. -->
        <AppMenu :groups="typeGroups">
          <AppButton
            color="neutral"
            variant="outline"
            trailing-icon="i-lucide-chevron-down"
            aria-label="Filter by event"
            class="min-w-44 max-w-full"
          >
            <span
              class="me-auto truncate"
              :class="{ 'text-dimmed': !types.length }"
            >
              {{ typesLabel }}
            </span>
          </AppButton>
        </AppMenu>
        <AppButton
          icon="i-lucide-share"
          color="neutral"
          variant="outline"
          @click="exportOpen = true"
        >
          Export
        </AppButton>
      </div>

      <ExportLogModal v-model:open="exportOpen" />

      <p
        v-if="log.archiveAvailable === false"
        class="text-xs text-muted"
      >
        This browser can't keep past games, so the log shows this game only.
      </p>

      <p
        v-if="!shown.length"
        class="py-6 text-center text-sm text-muted"
      >
        {{ emptyMessage }}
      </p>

      <ul
        v-else
        class="flex flex-col divide-y divide-default max-h-[60svh] overflow-y-auto"
        aria-label="Events"
      >
        <template
          v-for="row in rows"
          :key="row.kind === 'group' ? row.id : row.entry.id"
        >
          <!-- One action on several cards, such as removing a selection (#221). -->
          <li
            v-if="row.kind === 'group'"
            class="py-2"
          >
            <details>
              <summary class="flex items-center gap-3 cursor-pointer list-none">
                <AppIcon
                  :name="EVENT_LABELS[row.entries[0]!.type].icon"
                  class="size-8 p-1.5 text-muted shrink-0"
                />
                <div class="flex flex-col grow min-w-0">
                  <span class="truncate">{{ describeGroup(row.entries) }}</span>
                  <time
                    class="text-xs text-muted"
                    :datetime="new Date(row.entries[0]!.at).toISOString()"
                  >
                    {{ formatTime(row.entries[0]!.at) }}
                  </time>
                </div>
                <AppIcon
                  name="i-lucide-chevron-down"
                  class="size-4 text-muted shrink-0"
                />
              </summary>
              <ul class="ms-11 mt-1 flex flex-col gap-0.5 text-sm text-muted">
                <li
                  v-for="entry in row.entries"
                  :key="entry.id"
                  class="truncate"
                >
                  {{ describeEntry(entry) }}
                </li>
              </ul>
            </details>
          </li>
          <li
            v-else
            class="flex items-center gap-3 py-2"
            :class="{ 'bg-elevated/50': row.entry.type === 'gameMarker' }"
          >
            <SharedCardImage
              v-if="
                'card' in row.entry &&
                row.entry.card.imageUri &&
                settings.imagesEnabled
              "
              :landscape="row.entry.card.landscape"
              frame-class="w-11"
              :src="row.entry.card.imageUri"
              alt=""
              class="w-8 rounded-sm mtg-card-display"
            />
            <AppIcon
              v-else
              :name="EVENT_LABELS[row.entry.type].icon"
              class="size-8 p-1.5 text-muted"
            />

            <div class="flex flex-col grow min-w-0">
              <span class="truncate">{{ describeEntry(row.entry) }}</span>
              <time
                class="text-xs text-muted"
                :datetime="new Date(row.entry.at).toISOString()"
              >
                {{ formatTime(row.entry.at) }}
              </time>
            </div>

            <AppButton
              v-if="row.entry.type === 'fetched'"
              icon="i-lucide-sparkles"
              size="sm"
              variant="soft"
              :aria-label="`Cast ${row.entry.card.name}`"
              @click="castAgain(row.entry.card)"
            >
              Cast
            </AppButton>
          </li>
        </template>
      </ul>

      <p
        v-if="matchingCount > shown.length"
        class="text-xs text-muted text-center"
      >
        Showing the newest {{ shown.length }} of {{ matchingCount }}. Filter to
        find older events.
      </p>
    </template>

    <template
      v-if="log.archiveAvailable !== false"
      #footer
    >
      <AppButton
        icon="i-lucide-trash"
        :color="confirmingClear ? 'error' : 'neutral'"
        :variant="confirmingClear ? 'solid' : 'ghost'"
        size="sm"
        @click="clearHistory"
      >
        {{
          confirmingClear
            ? 'Click again to clear past games'
            : 'Clear past games'
        }}
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import SharedCardImage from '~/components/shared/CardImage.vue';
import AppButton from '~/components/shared/AppButton.vue';
import AppInput from '~/components/shared/AppInput.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import AppIcon from '~/components/shared/AppIcon';
import { useToast } from '~/composables/useToast';
import { refDebounced } from '@vueuse/core';
import { computed, ref, watch } from 'vue';
import ExportLogModal from './ExportLogModal.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { useSettingsStore } from '~/stores/settings';
import { useSmallScreen } from '~/composables/useSmallScreen';
import {
  EVENT_LABELS,
  EVENT_TYPES,
  describeEntry,
  describeGroup,
  filterEntries,
  groupRows,
  takeNewest,
  scryfallCardFromSnapshot,
  useEventLogStore,
  type EventType,
  type LoggedCard,
} from '..';

/** Rendering thousands of rows at once is slow on phones. */
const MAX_SHOWN = 200;

const log = useEventLogStore();
const battlefield = useBattlefieldStore();
const settings = useSettingsStore();
const toast = useToast();
const smallScreen = useSmallScreen();

const exportOpen = ref(false);
const name = ref('');
const nameDebounced = refDebounced(name, 200);
const types = ref<EventType[]>([]);

function toggleType(type: EventType) {
  types.value = types.value.includes(type)
    ? types.value.filter((t) => t !== type)
    : [...types.value, type];
}

/** The event filter's checklist: every type, checked when it's shown. */
const typeGroups = computed((): AppMenuItem[][] => [
  EVENT_TYPES.map((type) => ({
    label: EVENT_LABELS[type].label,
    icon: EVENT_LABELS[type].icon,
    checked: types.value.includes(type),
    onSelect: () => toggleType(type),
  })),
]);

/** The picked types, in the order they were picked, as the select showed. */
const typesLabel = computed(
  () =>
    types.value.map((type) => EVENT_LABELS[type].label).join(', ') ||
    'All events',
);

// Past games live in IndexedDB; read them when the window opens.
watch(
  () => log.windowIsOpen,
  (open) => {
    if (open) void log.loadHistory();
    else {
      confirmingClear.value = false;
      // Past games can be large; read them again next time (#173).
      log.unloadHistory();
    }
  },
  { immediate: true },
);

const emptyMessage = computed(() => {
  if (log.historyLoading) return 'Loading past games…';
  return log.pastEntries.length || log.entries.length
    ? 'No events match.'
    : 'Nothing logged yet.';
});

/** Clear past games asks for a second click, within a few seconds. */
const confirmingClear = ref(false);
let confirmTimer: ReturnType<typeof setTimeout> | undefined;
function clearHistory() {
  clearTimeout(confirmTimer);
  if (!confirmingClear.value) {
    confirmingClear.value = true;
    confirmTimer = setTimeout(() => (confirmingClear.value = false), 4000);
    return;
  }
  confirmingClear.value = false;
  log.clearHistory();
  toast.add({ title: 'Past games cleared', color: 'info' });
}

// The current game and past games are filtered apart, so a new event only
// refilters the current game; past games refilter when the filter changes
// (#173).
const filter = computed(() => ({
  types: types.value,
  name: nameDebounced.value,
}));
const matchingNow = computed(() => filterEntries(log.entries, filter.value));
const matchingPast = computed(() =>
  filterEntries(log.pastEntries, filter.value),
);
const matchingCount = computed(
  () => matchingNow.value.length + matchingPast.value.length,
);
const shown = computed(() =>
  takeNewest(matchingNow.value, matchingPast.value, MAX_SHOWN),
);
/** What was recorded together shows as one row (#221). */
const rows = computed(() => groupRows(shown.value));

const today = new Date().toDateString();
function formatTime(at: number) {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
  return date.toDateString() === today
    ? time
    : `${date.toLocaleDateString()} ${time}`;
}

/** Casts a fetched card again, such as after an accidental refetch. */
function castAgain(card: LoggedCard) {
  battlefield.castCard(scryfallCardFromSnapshot(card));
  toast.add({ title: `Cast ${card.name}`, color: 'success' });
}
</script>
