<template>
  <AppDialog
    v-model:open="open"
    role="alertdialog"
    :ui="{
      title: 'flex items-center gap-2',
      header: 'bg-error/45 text-xl',
      body: 'flex flex-col gap-6',
      footer: 'flex flex-row justify-between',
    }"
    :close="false"
    :description="`Confirm removing ${what} from the battlefield`"
  >
    <template #title>
      <AppIcon
        name="i-lucide-circle-alert"
        class="size-6"
      />
      Confirm
    </template>

    <template #body>
      <p>Do you want to remove {{ what }} from the battlefield?</p>
      <p v-if="freesOthers">
        Cards attached to {{ them }} or under {{ them }} stay on the board,
        detached.
      </p>
    </template>

    <template #footer>
      <AppButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="xl"
        @click="cancel"
      >
        Cancel
      </AppButton>
      <AppButton
        icon="i-lucide-trash"
        color="error"
        size="xl"
        @click="remove"
      >
        Remove {{ what }}
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { cardsLabel, useActionToast } from '~/composables/useActionToast';
import AppButton from '~/components/shared/AppButton.vue';
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import AppIcon from '~/components/shared/AppIcon';
import AppDialog from '~/components/shared/AppDialog.vue';
import { computed } from 'vue';
import { useRemoveAllAnimation } from '~/features/castAnimation';
import type { BoardCard } from '~/types/PlayArea';

/**
 * Confirms removing cards: the selected stacks' (#221), a stack's own card or
 * the card in its details (#290). It names a single card and counts several.
 * Each goes as a single Remove does: what's attached to it or under it stays.
 */
const open = defineModel<boolean>('open', { default: false });
const props = defineProps<{ cards: readonly BoardCard[] }>();
const emit = defineEmits<{ removed: []; canceled: [] }>();

const removeAll = useRemoveAllAnimation();

const what = computed(() => cardsLabel(props.cards));
const them = computed(() => (props.cards.length === 1 ? 'it' : 'them'));
const freesOthers = computed(() =>
  props.cards.some(
    (c) =>
      c.stack?.primary === c &&
      (c.stack.attachments.size || c.stack.unders.size),
  ),
);

const actionToast = useActionToast();

/** Only the Cancel button: CardDetails reopens on it, not on Escape. */
function cancel() {
  open.value = false;
  emit('canceled');
}

function remove() {
  open.value = false;
  emit('removed');
  actionToast(
    'selection.remove',
    `Removed ${cardsLabel(props.cards)}`,
    'i-lucide-trash',
    true,
  );
  void removeAll(props.cards);
}
</script>
