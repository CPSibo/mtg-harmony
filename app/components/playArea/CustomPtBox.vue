<template>
  <!-- A card's custom power and toughness, over its printed P/T box. With a
       mouse, each part is its own button: a click adds one, a right-click
       takes one away. On touch, parts that small are hard to hit, so the
       whole box is one button that opens a window to set them. With a
       mouse, the pencil beside it opens that window; touch doesn't need it. -->
  <div
    class="custom-pt"
    :class="{
      attaching: battlefield.isAttaching,
      landscape: isLandscape(card),
      'beside-defense': isLandscape(card) && !!card.modifiers.get('defense'),
    }"
    @dblclick.stop
  >
    <button
      v-if="!inputMode.isTouch"
      type="button"
      class="custom-pt-edit"
      aria-label="Set power and toughness"
      title="Set power and toughness"
      @click.stop="editPt?.(card)"
      @contextmenu.prevent.stop
    >
      <UIcon name="i-lucide-pencil" />
    </button>
    <div class="custom-pt-pill">
      <button
        v-if="inputMode.isTouch"
        type="button"
        class="custom-pt-part px-[0.3em]"
        :aria-label="`${label}. Tap to set them`"
        title="Tap to set power and toughness"
        @click.stop="editPt?.(card)"
      >
        {{ pt.power }}/{{ pt.toughness }}
      </button>
      <template v-else>
        <button
          type="button"
          class="custom-pt-part pl-[0.3em]"
          :aria-label="`Power ${pt.power}`"
          :title="partTitle('power', pt.power)"
          @click.stop="step('power', 1)"
          @contextmenu.prevent.stop="step('power', -1)"
        >
          {{ pt.power }}
        </button>
        <button
          type="button"
          class="custom-pt-part"
          :aria-label="`${label}: both`"
          :title="BOTH_TITLE"
          @click.stop="step('both', 1)"
          @contextmenu.prevent.stop="step('both', -1)"
        >
          /
        </button>
        <button
          type="button"
          class="custom-pt-part pr-[0.3em]"
          :aria-label="`Toughness ${pt.toughness}`"
          :title="partTitle('toughness', pt.toughness)"
          @click.stop="step('toughness', 1)"
          @contextmenu.prevent.stop="step('toughness', -1)"
        >
          {{ pt.toughness }}
        </button>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
// Nuxt UI's plain-Vue Icon; components/Icon.vue is the Nuxt-only variant.
import UIcon from '@nuxt/ui/runtime/vue/components/Icon.vue';
import { computed, inject } from 'vue';
import { EDIT_CUSTOM_PT } from '~/components/playArea/customPtEditor';
import { useBattlefieldStore } from '~/features/battlefield';
import { isLandscape } from '~/features/battlefield/cardFaces';
import { useInputModeStore } from '~/stores/inputMode';
import type { BoardCard, CustomPt, PtValue } from '~/types/PlayArea';

const props = defineProps<{
  card: BoardCard;
  pt: CustomPt;
}>();

const battlefield = useBattlefieldStore();
const inputMode = useInputModeStore();
const editPt = inject(EDIT_CUSTOM_PT, null);

const label = computed(
  () => `Power and toughness ${props.pt.power}/${props.pt.toughness}`,
);

function step(part: 'power' | 'toughness' | 'both', delta: number) {
  battlefield.stepCustomPt(props.card, part, delta);
}

const BOTH_TITLE = 'Click: +1/+1\nRight-click: −1/−1';

/** What a click does to one part; nothing to X or *. */
function partTitle(part: 'power' | 'toughness', value: PtValue) {
  if (typeof value !== 'number')
    return `${part === 'power' ? 'Power' : 'Toughness'} is ${value}: set it with the pencil`;
  return `Click: +1 ${part}\nRight-click: −1 ${part}`;
}
</script>

<style scoped>
/* A bordered pill over the printed P/T box in the card's bottom right, a
   little bigger so it covers it, with the pencil to its left. It's in the
   card image, so it turns with the card. */
.custom-pt {
  position: absolute;
  right: calc(var(--scaled-short) * 0.025);
  bottom: calc(var(--scaled-long) * 0.022);
  height: calc(var(--scaled-long) * 0.09);
  display: flex;
  align-items: center;
  gap: 0.15em;
  font-size: calc(var(--scaled-long) * 0.066);
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;

  /* Picking an attach target goes to the card under it. */
  &.attaching {
    pointer-events: none;
  }

  /* A landscape card's image turns a quarter clockwise to read (#281), so
     its top right is the card's bottom right. The box goes there, turned a
     quarter back to read upright: pivoting on its own bottom right, which
     sits in that corner, it swings down into the image. */
  &.landscape {
    right: calc(var(--scaled-short) * 0.022);
    bottom: calc(100% - var(--scaled-long) * 0.025);
    transform-origin: bottom right;
    rotate: -90deg;
  }

  /* A battle's defense shield has that corner (#272): the box sits beside
     it, toward the card's left. */
  &.landscape.beside-defense {
    bottom: calc(100% - var(--scaled-long) * 0.01 - var(--scaled-short) * 0.19);
  }
}

.custom-pt-pill {
  height: 100%;
  min-width: calc(var(--scaled-short) * 0.26);
  display: flex;
  align-items: stretch;
  justify-content: center;
  color: var(--ui-text-inverted);
  background: var(--ui-primary);
  border: calc(var(--scaled-short) * 0.008) solid
    color-mix(in oklab, var(--ui-primary) 45%, black);
  border-radius: 999px;
  box-shadow: 0 0.05em 0.15em rgb(0 0 0 / 50%);
}

.custom-pt-part {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 1 0 auto;
  cursor: pointer;
  border-radius: inherit;

  &:hover {
    background: color-mix(in oklab, var(--ui-primary) 80%, white);
  }
}

/* Quieter than the pill, but solid enough to see on light art: a dark
   bordered circle as tall as the pill. */
.custom-pt-edit {
  height: 100%;
  aspect-ratio: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8em;
  cursor: pointer;
  color: white;
  background: color-mix(in oklab, var(--color-zinc-900) 88%, transparent);
  border: calc(var(--scaled-short) * 0.008) solid var(--color-zinc-400);
  border-radius: 999px;
  box-shadow: 0 0.05em 0.15em rgb(0 0 0 / 50%);

  &:hover {
    color: var(--ui-primary);
    border-color: var(--ui-primary);
  }
}

.custom-pt-part,
.custom-pt-edit {
  &:focus-visible {
    outline: 2px solid var(--ui-text-highlighted);
    outline-offset: -2px;
  }
}
</style>
