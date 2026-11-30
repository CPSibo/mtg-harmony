<template>
  <AppDialog
    v-model:open="open"
    title="Start a new game?"
    description="It's been over 2 hours since anything happened."
    :ui="
      log.nearlyFull
        ? {
            header: 'bg-warning',
            title: 'text-inverted',
            description: 'text-inverted',
            footer: 'flex flex-row justify-between',
          }
        : { footer: 'flex flex-row justify-between' }
    "
    @update:open="(value) => !value && dismiss()"
  >
    <template #body>
      <p v-if="log.nearlyFull">
        This game's event log is filling up the space it has on this device.
        Once full, it drops older entries. Start a <strong>New game</strong>
        from the menu at the start of each game to keep its history.
      </p>
      <p v-else>
        A new game clears the board and On-deck, like
        <strong>New game</strong> in the menu. The event log keeps everything.
      </p>
    </template>

    <template #footer>
      <AppButton
        color="neutral"
        variant="ghost"
        @click="dismiss"
      >
        Keep playing
      </AppButton>
      <AppButton
        icon="i-lucide-flag"
        color="primary"
        @click="startNewGame"
      >
        New game
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import { useDocumentVisibility } from '@vueuse/core';
import { onMounted, ref, watch } from 'vue';
import { useReset } from '~/composables/useReset';
import { useBattlefieldStore } from '~/features/battlefield';
import { shouldOfferNewGame, useEventLogStore } from '..';
import { useTourStore } from '~/features/tour';

/**
 * A soft, dismissible offer of a new game after 2 hours without events,
 * when there are cards on the board. Checked when the app opens and when its tab comes back into view.
 */
const log = useEventLogStore();
const reset = useReset();
const battlefield = useBattlefieldStore();

const offerNewGame = () =>
  shouldOfferNewGame(log, Date.now(), battlefield.stacks.length > 0);
const open = ref(false);

// It waits while the intro or the tour is up (#110), then checks.
const tour = useTourStore();
const tourUp = () => tour.introOpen || tour.running;

function check() {
  if (!tourUp() && offerNewGame()) open.value = true;
}

onMounted(check);
const visibility = useDocumentVisibility();
watch(visibility, (value) => value === 'visible' && check());
watch(tourUp, (up) => !up && check());

// Closing any way but "New game" (button, X, Escape) dismisses the offer.
function dismiss() {
  open.value = false;
  if (offerNewGame()) log.dismissNewGameOffer();
}

function startNewGame() {
  open.value = false;
  reset.newGame('idlePrompt');
}
</script>
