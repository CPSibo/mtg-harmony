<template>
  <div
    class="stack-actions flex-col gap-4 flex"
    :class="{ 'is-touch': isTouch }"
    :data-forced-hover="
      (forcedHover === stack.primary.id && !battlefield.isAttaching) ||
      undefined
    "
    @click.capture="selection.setMode(false)"
  >
    <StackActionButton
      class="bg-primary/80"
      :label="stack.primary.tapped ? 'Untap' : 'Tap'"
      :disabled="battlefield.isAttaching"
      @click="battlefield.toggleTapped(stack.primary)"
    >
      <span
        class="ms"
        :class="{
          'ms-untap': stack.primary.tapped,
          'ms-tap': !stack.primary.tapped,
        }"
      />
    </StackActionButton>

    <StackActionButton
      class="bg-slate-300/85"
      label="Card details"
      icon="ellipsis"
      :disabled="battlefield.isAttaching"
      @click="emits('showCardDetails', stack.primary)"
    />

    <!-- The board holds the one copy menu and opens it here (#302). -->
    <StackActionButton
      class="bg-slate-300/85"
      label="Copy"
      icon="copy"
      aria-haspopup="menu"
      aria-expanded="false"
      :disabled="battlefield.isAttaching"
      @click="emits('copy', stack.primary, $event.currentTarget as HTMLElement)"
    />

    <StackActionButton
      class="bg-error/80"
      label="Remove card"
      icon="trash"
      :disabled="battlefield.isAttaching"
      @click="emits('removeCard', stack.primary)"
    />
  </div>
</template>

<script setup lang="ts">
import StackActionButton from '~/components/playArea/StackActionButton.vue';
import { forcedHover } from '~/components/playArea/forcedHover';
import { useInputModeStore } from '~/stores/inputMode';
import { storeToRefs } from 'pinia';
import { useBattlefieldStore, useSelectionStore } from '~/features/battlefield';
import type { BoardCard, BoardCardStack } from '~/types/PlayArea';

defineProps<{
  stack: BoardCardStack;
}>();

const emits = defineEmits<{
  showCardDetails: [BoardCard];
  // The board confirms it, with the one dialog it shares (#290).
  removeCard: [BoardCard];
  // The board opens its one copy menu at the button (#302).
  copy: [BoardCard, HTMLElement];
}>();

const inputModeStore = useInputModeStore();
const { isTouch } = storeToRefs(inputModeStore);

const battlefield = useBattlefieldStore();
// A stack's own buttons are outside selection mode (#235).
const selection = useSelectionStore();
</script>

<style scoped>
.stack-actions {
  width: var(--actions-total-width);
  padding-right: var(--actions-padding-right);
  z-index: 1;
  position: relative;

  /* Hidden but still in the tab order, so Tab can reach a card's actions
     (#170). The container keeps its pointer events, so hovering where the
     actions sit shows them. The tour shows them too, pointing at them
     (#110). One :not() list, so the rule stays weaker than the hover rule
     below. */
  &:not(.is-touch, [data-menu-open], [data-forced-hover]) > * {
    opacity: 0;
    pointer-events: none;
  }
}

/* Keyboard focus on the card or its actions shows them too; a click doesn't,
   so they don't stay up after the mouse leaves. */
.board-card-stack:hover,
.board-card-stack:has(:focus-visible) {
  .stack-actions > * {
    opacity: 1;
    pointer-events: auto;
  }
}
</style>
