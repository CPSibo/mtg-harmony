<template>
  <AppDialog
    v-model:open="open"
    role="alertdialog"
    :ui="{
      title: 'flex items-center gap-2 text-inverted',
      description: 'text-inverted',
      header: 'bg-error',
      body: 'flex flex-col gap-6',
      footer: 'flex flex-row justify-between',
    }"
    :close="false"
    description="Confirm that you want to reset the app"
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
        <li>The On-deck card and the cards fetched ahead</li>
        <li>All settings</li>
        <li>The event log</li>
      </ul>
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
        icon="i-lucide-trash"
        color="error"
        variant="solid"
        @click="resetAppData"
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

const resetAppData = () => {
  reset.resetAppData();

  open.value = false;
};
</script>
