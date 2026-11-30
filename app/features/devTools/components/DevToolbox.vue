<template>
  <!-- Not modal, so the board and On-deck stay usable beside it. -->
  <AppDialog
    v-model:open="devToolsOpen"
    side="right"
    title="Dev tools"
    description="Not in builds from main (#268)."
    :modal="false"
    :dismissible="false"
    :ui="{ body: 'flex flex-col gap-6' }"
  >
    <template #body>
      <!-- One section per tool. -->
      <OnDeckQueueTool />
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppDialog from '~/components/shared/AppDialog.vue';
import OnDeckQueueTool from './OnDeckQueueTool.vue';
import { devToolsOpen } from '../state';
</script>
