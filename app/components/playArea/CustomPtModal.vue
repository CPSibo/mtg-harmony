<template>
  <!-- Sets a card's custom power and toughness with buttons big enough for
       a finger, or by typing a number, X or *. Each change applies at once. -->
  <UModal
    v-model:open="open"
    title="Power and toughness"
    :description="card?.scryfallInfo.name"
    :ui="{ content: 'sm:max-w-sm', body: 'flex flex-col gap-4' }"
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
            class="w-24 font-medium capitalize"
          >
            {{ part }}
          </label>
          <UButton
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
          <UButton
            icon="i-lucide-plus"
            color="neutral"
            variant="soft"
            size="xl"
            :aria-label="`Raise ${part}`"
            :disabled="typeof card.customPt[part] !== 'number'"
            @click="battlefield.stepCustomPt(card, part, 1)"
          />
        </div>

        <div class="flex gap-2">
          <UButton
            color="neutral"
            variant="soft"
            size="xl"
            block
            @click="battlefield.stepCustomPt(card, 'both', -1)"
          >
            −1/−1
          </UButton>
          <UButton
            color="neutral"
            variant="soft"
            size="xl"
            block
            @click="battlefield.stepCustomPt(card, 'both', 1)"
          >
            +1/+1
          </UButton>
        </div>

        <p class="text-sm text-muted">Type a whole number, X or *.</p>
      </template>
    </template>

    <template #footer>
      <UButton
        color="primary"
        size="xl"
        class="ml-auto"
        @click="open = false"
      >
        Done
      </UButton>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import UButton from '@nuxt/ui/components/Button.vue';
import UInput from '@nuxt/ui/components/Input.vue';
import UModal from '@nuxt/ui/components/Modal.vue';
import { reactive } from 'vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { parsePtInput } from '~/features/battlefield/customPt';
import type { BoardCard } from '~/types/PlayArea';

const open = defineModel<boolean>('open', { default: false });

const props = defineProps<{
  card: BoardCard | undefined;
}>();

const PARTS = ['power', 'toughness'] as const;
type Part = (typeof PARTS)[number];

const battlefield = useBattlefieldStore();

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
</script>
