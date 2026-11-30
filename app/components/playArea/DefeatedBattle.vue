<template>
  <!-- Says when a battle is defeated (#272); the toast offers what's next. -->
  <span hidden />
</template>

<script setup lang="ts">
import { useToast } from '~/composables/useToast';
import { watch } from 'vue';
import { isToken, useBattlefieldStore } from '~/features/battlefield';

const battlefield = useBattlefieldStore();
const toast = useToast();

/**
 * A defeated battle is exiled. A mirrored Siege is then cast transformed, so
 * it offers to flip; a token stops existing in exile, so it offers to go.
 * Either way the player chooses: something may have changed the rules.
 */
watch(
  () => battlefield.defeatedBattle,
  (card) => {
    if (!card) return;
    battlefield.defeatedBattle = null;
    const name =
      card.scryfallInfo.card_faces?.[0]?.name ?? card.scryfallInfo.name;
    const token = isToken(card);
    toast.add({
      title: `${name} is defeated`,
      description: token
        ? 'A token stops existing once it is exiled.'
        : 'Its controller may cast it transformed.',
      icon: 'i-lucide-swords',
      color: 'info',
      duration: 8000,
      actions: [
        token
          ? {
              label: 'Remove',
              icon: 'i-lucide-trash',
              color: 'neutral',
              variant: 'outline',
              onClick: () => void battlefield.removeCard(card),
            }
          : {
              label: 'Flip over',
              icon: 'i-lucide-flip-horizontal-2',
              color: 'neutral',
              variant: 'outline',
              onClick: () => battlefield.toggleFlipped(card),
            },
      ],
    });
  },
);
</script>
