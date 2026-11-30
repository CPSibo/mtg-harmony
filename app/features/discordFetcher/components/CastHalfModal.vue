<template>
  <!-- Which half of a split or adventure card On-deck casts (#271), asked as it's cast,
       like a Room's doors (#145). Closing it any other way casts nothing. -->
  <AppDialog
    :open="!!card"
    title="Which half is cast?"
    :description="card?.name"
    :ui="{ body: 'flex flex-col gap-2', footer: 'flex justify-end' }"
    @update:open="(open) => !open && emit('cancel')"
  >
    <template #body>
      <AppButton
        v-for="half in halves"
        :key="half.name"
        icon="i-lucide-wand-sparkles"
        :color="half.aspect.fused ? 'neutral' : 'primary'"
        variant="soft"
        size="xl"
        block
        class="justify-start"
        @click="emit('choose', half.aspect)"
      >
        <span class="flex-1 text-left">{{ half.name }}</span>
        <span
          class="flex items-center gap-0.5"
          :aria-label="half.cost"
        >
          <template
            v-for="(part, j) in manaSymbols(half.cost)"
            :key="j"
          >
            <i
              v-if="'symbol' in part"
              :class="part.symbol"
              aria-hidden="true"
            />
            <span v-else>{{ part.text }}</span>
          </template>
        </span>
      </AppButton>
    </template>

    <template #footer>
      <AppButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        @click="emit('cancel')"
      >
        Cancel
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import { computed } from 'vue';
import { castChoices, type CardAspect } from '~/features/battlefield/cardFaces';
import type { ScryfallCard } from '~/types/Scryfall';
import { manaSymbols } from '~/utils/manaSymbols';

const props = defineProps<{ card: ScryfallCard | null }>();
const emit = defineEmits<{ choose: [CardAspect]; cancel: [] }>();

const halves = computed(() => (props.card ? castChoices(props.card) : []));
</script>
