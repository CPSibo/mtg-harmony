<template>
  <!-- Sets a card's custom power and toughness with buttons big enough for
       a finger, or by typing a number, X or *. Each change applies at once. -->
  <!-- Turning custom P/T off waits for the window to close, so its rows
       don't vanish while it fades. -->
  <AppDialog
    v-model:open="open"
    title="Power and toughness"
    :description="card?.scryfallInfo.name"
    :ui="{
      content: 'sm:max-w-md',
      body: 'flex flex-col gap-4',
      footer: 'flex justify-between',
    }"
    @after:leave="finishTurningOff"
  >
    <template #body>
      <template v-if="card?.customPt">
        <div
          v-for="part in PARTS"
          :key="part"
          class="flex items-center gap-2"
        >
          <label
            :for="`custom-pt-${part}`"
            class="w-5 shrink-0 font-medium md:w-22"
          >
            <!-- Small screens show just the initial; screen readers still
                 hear the whole word. The capitals are in the text, not CSS
                 capitalize: Chrome stopped applying that after the window
                 crossed the breakpoint. -->
            <span
              aria-hidden="true"
              class="md:hidden"
              >{{ LABELS[part][0] }}</span
            >
            <span class="max-md:sr-only">{{ LABELS[part] }}</span>
          </label>
          <AppButton
            icon="i-lucide-minus"
            color="neutral"
            variant="soft"
            size="xl"
            :aria-label="`Lower ${part}`"
            :disabled="typeof card.customPt[part] !== 'number'"
            @click="battlefield.stepCustomPt(card, part, -1)"
          />
          <UInput
            :id="`custom-pt-${part}`"
            :model-value="texts[part] ?? String(card.customPt[part])"
            size="xl"
            class="w-20"
            :ui="{ base: 'text-center' }"
            :color="
              texts[part] === undefined || valid(part) ? 'primary' : 'error'
            "
            :highlight="texts[part] !== undefined && !valid(part)"
            autocomplete="off"
            enterkeyhint="done"
            @update:model-value="(value) => type(part, String(value))"
            @blur="texts[part] = undefined"
            @keydown.enter="($event.target as HTMLInputElement).blur()"
          />
          <AppButton
            icon="i-lucide-plus"
            color="neutral"
            variant="soft"
            size="xl"
            :aria-label="`Raise ${part}`"
            :disabled="typeof card.customPt[part] !== 'number'"
            @click="battlefield.stepCustomPt(card, part, 1)"
          />
          <AppButton
            v-for="letter in LETTERS"
            :key="letter"
            :color="card.customPt[part] === letter ? 'primary' : 'neutral'"
            variant="soft"
            size="xl"
            class="w-10 justify-center"
            :aria-label="`Set ${part} to ${letter}`"
            :aria-pressed="card.customPt[part] === letter"
            @click="toggleLetter(card, part, letter)"
          >
            {{ letter }}
          </AppButton>
        </div>

        <div class="flex gap-2">
          <AppButton
            color="neutral"
            variant="soft"
            size="xl"
            block
            @click="battlefield.stepCustomPt(card, 'both', -1)"
          >
            −1/−1
          </AppButton>
          <AppButton
            color="neutral"
            variant="soft"
            size="xl"
            block
            @click="battlefield.stepCustomPt(card, 'both', 1)"
          >
            +1/+1
          </AppButton>
        </div>
      </template>
    </template>

    <template #footer>
      <AppButton
        icon="i-lucide-x"
        color="neutral"
        variant="ghost"
        size="xl"
        @click="turnOff"
      >
        Turn off
      </AppButton>
      <AppButton
        color="primary"
        size="xl"
        @click="open = false"
      >
        Done
      </AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import UInput from '@nuxt/ui/components/Input.vue';
import AppDialog from '~/components/shared/AppDialog.vue';
import { reactive } from 'vue';
import { cardsLabel, useActionToast } from '~/composables/useActionToast';
import { useBattlefieldStore } from '~/features/battlefield';
import { parsePtInput, printedNumber } from '~/features/battlefield/customPt';
import type { BoardCard, PtValue } from '~/types/PlayArea';

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
  card: BoardCard | undefined;
}>();

const PARTS = ['power', 'toughness'] as const;
type Part = (typeof PARTS)[number];
const LABELS: Record<Part, string> = { power: 'Power', toughness: 'Toughness' };

/** Set with a tap: hard to type on a phone's keyboard. */
const LETTERS: readonly PtValue[] = ['X', '*'];

const battlefield = useBattlefieldStore();
const actionToast = useActionToast();

/**
 * What's typed in each field while it has focus, so a half-typed value ('-')
 * stays put. Unset shows the card's value.
 */
const texts = reactive<Partial<Record<Part, string>>>({});

const valid = (part: Part) => parsePtInput(texts[part] ?? '') !== undefined;

/** Applies what's typed as soon as it's a value; anything else waits. */
function type(part: Part, text: string) {
  texts[part] = text;
  const value = parsePtInput(text);
  if (props.card && value !== undefined)
    battlefield.setCustomPt(props.card, part, value);
}

/**
 * Sets `part` to X or *, or, when it already is, back to a number: the card's
 * printed one, else 1.
 */
function toggleLetter(card: BoardCard, part: Part, letter: PtValue) {
  texts[part] = undefined;
  const value =
    card.customPt?.[part] === letter ? printedNumber(card, part) : letter;
  battlefield.setCustomPt(card, part, value);
}

// The card to turn custom P/T off for once the window has closed.
let turningOff: BoardCard | undefined;

function turnOff() {
  turningOff = props.card;
  open.value = false;
}

function finishTurningOff() {
  const card = turningOff;
  turningOff = undefined;
  if (!card?.customPt) return;
  battlefield.toggleCustomPt(card);
  actionToast(
    'card.customPt',
    `Custom P/T off for ${cardsLabel([card])}`,
    'i-lucide-swords',
  );
}
</script>
