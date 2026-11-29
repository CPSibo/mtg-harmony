<template>
  <!-- A card's loyalty or defense counters, drawn in the frame the card
       prints them in (#272): the planeswalker's loyalty badge, the battle's
       spiked shield. With a mouse, a click adds one and a right-click takes
       one away; on touch, a tap opens the card's counters. -->
  <button
    type="button"
    class="printed-counter"
    :class="[kind, { attaching: battlefield.isAttaching, raised }]"
    :aria-label="`${name} ${count}`"
    :title="
      inputMode.isTouch
        ? `${name} ${count}. Tap to change it`
        : `${name} ${count}\nClick: +1\nRight-click: −1`
    "
    @click.stop="inputMode.isTouch ? emit('open') : step(1)"
    @contextmenu.prevent.stop="step(-1)"
    @dblclick.stop
  >
    <span
      v-if="kind === 'defense'"
      class="frame ms ms-defense"
      aria-hidden="true"
    />
    <span
      v-if="kind === 'defense'"
      class="frame-border ms ms-defense-border"
      aria-hidden="true"
    />
    <span
      v-else
      class="frame ms ms-loyalty-start"
      aria-hidden="true"
    />
    <span class="count">{{ count }}</span>
  </button>
</template>

<script setup lang="ts">
import { useBattlefieldStore } from '~/features/battlefield';
import { useInputModeStore } from '~/stores/inputMode';
import type { BoardCard } from '~/types/PlayArea';

const props = defineProps<{
  card: BoardCard;
  kind: 'loyalty' | 'defense';
  count: number;
  /** Sits above the custom P/T pill, which covers the loyalty spot. */
  raised?: boolean;
}>();

const emit = defineEmits<{ open: [] }>();

const battlefield = useBattlefieldStore();
const inputMode = useInputModeStore();

const name = props.kind === 'loyalty' ? 'Loyalty' : 'Defense';

function step(delta: number) {
  battlefield.changeModifier([props.card], props.kind, delta);
}
</script>

<style scoped>
/* Over the printed frame, a little bigger so it covers it. In the card
   image, so it turns with the card: a battle's image is printed sideways, so
   its defense is in the image's top right. */
.printed-counter {
  position: absolute;
  display: grid;
  place-items: center;
  width: calc(var(--scaled-short) * 0.17);
  aspect-ratio: 1;
  cursor: pointer;
  font-weight: 700;
  line-height: 1;
  color: white;
  filter: drop-shadow(0 0.05em 0.1em rgb(0 0 0 / 60%));

  > * {
    grid-area: 1 / 1;
  }

  &.loyalty {
    right: calc(var(--scaled-short) * 0.02);
    bottom: calc(var(--scaled-long) * 0.015);
  }

  &.loyalty.raised {
    bottom: calc(var(--scaled-long) * 0.12);
  }

  &.defense {
    right: calc(var(--scaled-short) * 0.015);
    top: calc(var(--scaled-long) * 0.01);
  }

  &:hover .frame {
    color: color-mix(in oklab, var(--color-zinc-900) 70%, var(--ui-primary));
  }

  &:focus-visible {
    outline: 2px solid var(--ui-text-highlighted);
    outline-offset: 2px;
  }

  /* Picking an attach target goes to the card under it. */
  &.attaching {
    pointer-events: none;
  }
}

.frame,
.frame-border {
  font-size: calc(var(--scaled-short) * 0.17);
}

/* Over mana-overrides.css, which lets the shield take the text color as a
   menu icon. */
.printed-counter .frame {
  color: var(--color-zinc-900);
}

.frame-border {
  color: white;
}

.count {
  font-size: calc(var(--scaled-short) * 0.075);
  /* Upright however the card has turned. */
  rotate: calc(var(--rotate, 0deg) * -1);
}

.loyalty .count {
  /* The badge's body sits a touch below its middle. */
  translate: 0 8%;
}
</style>
