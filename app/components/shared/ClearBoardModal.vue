<template>
  <AppDialog
    v-model:open="open"
    role="alertdialog"
    :ui="{
      title: 'flex items-center gap-2 text-inverted',
      description: 'text-inverted',
      header: 'bg-warning',
      body: 'flex flex-col gap-6',
      footer: 'flex flex-row justify-between',
    }"
    :close="false"
    description="Confirm that you want to clear the board"
  >
    <template #title>
      <AppIcon
        name="i-lucide-circle-alert"
        class="size-5"
      />
      Confirm
    </template>

    <template #body>
      <p>This will remove:</p>
      <ul>
        <li>All cards on the board</li>
      </ul>
      <p>The game goes on; the event log notes the cleared board.</p>
    </template>

    <template #footer>
      <AppButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        @click="open = false"
      >
        Cancel
      </AppButton>
      <AppButton
        icon="i-lucide-brush-cleaning"
        color="warning"
        variant="solid"
        @click="clearBoard"
      >
        Confirm
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import AppIcon from '~/components/shared/AppIcon';
import AppDialog from '~/components/shared/AppDialog.vue';
import { useReset } from '~/composables/useReset';
const reset = useReset();

const open = defineModel<boolean>('open');

const clearBoard = () => {
  reset.clearBoard();

  open.value = false;
};
</script>
