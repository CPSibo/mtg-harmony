<template>
  <!-- Not modal, so the board and On-deck stay usable beside it. -->
  <USlideover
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
  </USlideover>
</template>

<script setup lang="ts">
import USlideover from '@nuxt/ui/components/Slideover.vue';
import OnDeckQueueTool from './OnDeckQueueTool.vue';
import { devToolsOpen } from '../state';
</script>
