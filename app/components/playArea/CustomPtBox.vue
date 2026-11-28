<template>
  <!-- A card's custom power and toughness, over its printed P/T box. With a
       mouse, each part is its own button: a click adds one, a right-click
       takes one away. On touch, parts that small are hard to hit, so the
       whole box is one button that opens a window to set them. -->
  <div
    class="custom-pt"
    :class="{ attaching: battlefield.isAttaching }"
    @dblclick.stop
  >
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
</template>

<script setup lang="ts">
import { computed, inject } from 'vue';
import { EDIT_CUSTOM_PT } from '~/components/playArea/customPtEditor';
import { useBattlefieldStore } from '~/features/battlefield';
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
    return `${part === 'power' ? 'Power' : 'Toughness'} is ${value}: set it in card details`;
  return `Click: +1 ${part}\nRight-click: −1 ${part}`;
}
</script>

<style scoped>
/* A bordered pill over the printed P/T box in the card's bottom right, a
   little bigger so it covers it. It's in the card image, so it turns with
   the card. */
.custom-pt {
  position: absolute;
  right: calc(var(--scaled-short) * 0.045);
  bottom: calc(var(--scaled-long) * 0.028);
  min-width: calc(var(--scaled-short) * 0.22);
  height: calc(var(--scaled-long) * 0.075);
  display: flex;
  align-items: stretch;
  justify-content: center;
  font-size: calc(var(--scaled-long) * 0.055);
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  color: var(--ui-text-inverted);
  background: var(--ui-primary);
  border: calc(var(--scaled-short) * 0.008) solid
    color-mix(in oklab, var(--ui-primary) 45%, black);
  border-radius: 999px;
  box-shadow: 0 0.05em 0.15em rgb(0 0 0 / 50%);

  /* Picking an attach target goes to the card under it. */
  &.attaching {
    pointer-events: none;
  }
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

  &:focus-visible {
    outline: 2px solid var(--ui-text-highlighted);
    outline-offset: -2px;
  }
}
</style>
