<template>
  <!-- What follows the pointer while dragging a card onto the board. -->
  <Teleport to="body">
    <template v-if="at">
      <SharedCardImage
        v-if="imageUri && settings.imagesEnabled && landscape"
        landscape
        frame-class="drag-ghost"
        :frame-style="{ ...style, width: `${(width * 17) / 12}px` }"
        :src="imageUri"
        alt=""
        aria-hidden="true"
      />
      <img
        v-else-if="imageUri && settings.imagesEnabled"
        :src="imageUri"
        alt=""
        aria-hidden="true"
        class="drag-ghost"
        :class="{ 'rotate-180': aspect?.turned }"
        :style="style"
      />
      <SharedCardText
        v-else
        :card="card"
        :face="aspect && aspectFace(card, aspect)"
        aria-hidden="true"
        class="drag-ghost"
        :style="style"
      />
    </template>
  </Teleport>
</template>

<script setup lang="ts">
import SharedCardImage from '~/components/shared/CardImage.vue';
import {
  aspectFace,
  isLandscapeFace,
  type CardAspect,
} from '~/features/battlefield/cardFaces';
import type { Position } from '@vueuse/core';
import { computed } from 'vue';
import SharedCardText from '~/components/shared/CardText.vue';
import { useSettingsStore } from '~/stores/settings';
import type { ScryfallCard } from '~/types/Scryfall';

const props = defineProps<{
  card: ScryfallCard;
  imageUri?: string | null;
  /** The ghost's center in screen px, or null when not dragging. */
  at: Position | null;
  width: number;
  /** The side it's previewed on, and whether it's turned (#266). */
  aspect?: CardAspect;
}>();

const settings = useSettingsStore();
const landscape = computed(() =>
  isLandscapeFace(props.card, props.aspect?.flipped),
);

const style = computed(() => ({
  left: `${props.at?.x ?? 0}px`,
  top: `${props.at?.y ?? 0}px`,
  width: `${props.width}px`,
}));
</script>

<style lang="scss" scoped>
.drag-ghost {
  position: fixed;
  z-index: 100;
  transform: translate(-50%, -50%) rotate(-3deg);
  pointer-events: none;
  opacity: 0.85;
  border-radius: 4%;
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.5);
}
</style>
