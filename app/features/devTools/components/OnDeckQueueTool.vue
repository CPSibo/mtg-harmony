<template>
  <section class="flex flex-col gap-3">
    <h3 class="font-semibold">On-deck queue</h3>
    <p class="text-sm text-muted">
      Picks go to the front, so Next card shows them. A random card of each
      kind, or any Scryfall query or exact name.
    </p>

    <div class="flex flex-wrap gap-1">
      <AppButton
        v-for="pick in QUICK_PICKS"
        :key="pick.label"
        size="xs"
        variant="soft"
        :label="pick.label"
        :loading="busy === pick.label"
        :disabled="!!busy"
        @click="pickCard('query', pick.query, pick.label)"
      />
    </div>

    <AppInput
      v-model="text"
      placeholder="Scryfall query or exact card name"
      @keydown.enter="pickCard('query', text, 'query')"
    />
    <div class="flex gap-2">
      <AppButton
        size="sm"
        label="Random match"
        :loading="busy === 'query'"
        :disabled="!!busy || !text.trim()"
        @click="pickCard('query', text, 'query')"
      />
      <AppButton
        size="sm"
        variant="outline"
        label="Exact name"
        :loading="busy === 'name'"
        :disabled="!!busy || !text.trim()"
        @click="pickCard('name', text, 'name')"
      />
    </div>

    <label class="flex items-center gap-2 text-sm">
      <AppSwitch v-model="showNow" />
      Show picks straight away
    </label>

    <p
      v-if="error"
      class="text-sm text-error"
    >
      {{ error }}
    </p>

    <ol class="flex flex-col gap-1 text-sm">
      <li
        v-for="(card, i) in fetcher.queue"
        :key="card.id"
        class="flex items-center gap-1"
      >
        <span class="flex-1 truncate">
          {{ i + 1 }}. {{ card.scryfallInfo.name }}
          <span class="text-xs text-muted">{{ card.scryfallInfo.layout }}</span>
        </span>
        <AppButton
          size="xs"
          variant="ghost"
          icon="i-lucide-arrow-up"
          :aria-label="`Move ${card.scryfallInfo.name} up`"
          :disabled="i === 0"
          @click="move(i)"
        />
        <AppButton
          size="xs"
          variant="ghost"
          color="error"
          icon="i-lucide-x"
          :aria-label="`Remove ${card.scryfallInfo.name}`"
          @click="remove(i)"
        />
      </li>
    </ol>

    <AppButton
      class="self-start"
      size="sm"
      color="warning"
      variant="soft"
      label="Clear queue"
      :disabled="!fetcher.queue.length"
      @click="fetcher.setQueue([])"
    />
  </section>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppInput from '~/components/shared/AppInput.vue';
import AppSwitch from '~/components/shared/AppSwitch.vue';
import { ref } from 'vue';
import { createBoardCard } from '~/features/battlefield';
import { useDiscordFetcherStore } from '~/features/discordFetcher';
import {
  fetchDevCard,
  QUICK_PICKS,
  type DevLookup,
} from '~/features/devTools/scryfall';

const fetcher = useDiscordFetcherStore();

const text = ref('');
const showNow = ref(false);
/** What's being looked up: a quick pick's label, 'query' or 'name'. */
const busy = ref<string | null>(null);
const error = ref('');

async function pickCard(kind: DevLookup, lookup: string, what: string) {
  if (!lookup.trim() || busy.value) return;
  busy.value = what;
  error.value = '';
  try {
    const card = createBoardCard(await fetchDevCard(kind, lookup));
    fetcher.setQueue([card, ...fetcher.queue]);
    // Steps forward instead after Previous card, as Next card does.
    if (showNow.value) await fetcher.next();
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
  } finally {
    busy.value = null;
  }
}

function move(i: number) {
  const cards = [...fetcher.queue];
  cards.splice(i - 1, 0, ...cards.splice(i, 1));
  fetcher.setQueue(cards);
}

function remove(i: number) {
  fetcher.setQueue(fetcher.queue.filter((_, j) => j !== i));
}
</script>
