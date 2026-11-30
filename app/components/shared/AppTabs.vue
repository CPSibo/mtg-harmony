<template>
  <div class="flex flex-col items-center gap-2">
    <!-- Nuxt UI's pill tabs, xl: the selected one on a primary pill that
         slides between them. -->
    <div
      ref="list"
      role="tablist"
      class="relative isolate flex w-full rounded-lg bg-elevated p-1"
      @keydown="onKeydown"
    >
      <span
        class="absolute inset-y-1 left-0 -z-1 rounded-md bg-primary shadow-xs transition-[translate,width] duration-200 ease-out motion-reduce:transition-none"
        :style="indicator"
        aria-hidden="true"
      />
      <button
        v-for="(item, i) in items"
        :id="tabId(i)"
        :key="item.slot"
        type="button"
        role="tab"
        :aria-selected="i === selected"
        :aria-controls="i === selected ? panelId : undefined"
        :tabindex="i === selected ? 0 : -1"
        :data-state="i === selected ? 'active' : 'inactive'"
        class="relative inline-flex min-w-0 grow items-center justify-center gap-2 rounded-md px-3 py-2 text-base font-medium outline-primary/25 transition-colors focus-visible:outline-3 data-[state=active]:text-inverted data-[state=inactive]:text-muted hover:data-[state=inactive]:text-default"
        @click="select(i)"
      >
        <AppIcon
          v-if="item.icon"
          :name="item.icon"
          class="size-6 shrink-0"
        />
        <span class="truncate">{{ item.label }}</span>
      </button>
    </div>

    <!-- Only the open panel is rendered, as Reka's tabs did. -->
    <div
      :id="panelId"
      :key="items[selected]?.slot"
      role="tabpanel"
      tabindex="0"
      data-state="active"
      :aria-labelledby="tabId(selected)"
      class="w-full rounded-md outline-primary/25 focus-visible:outline-3"
      :class="contentClass"
    >
      <slot :name="items[selected]?.slot" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useResizeObserver } from '@vueuse/core';
import { nextTick, onMounted, ref, useId, useTemplateRef } from 'vue';
import AppIcon from '~/components/shared/AppIcon';

/**
 * Tabs (#309), on the ARIA tabs pattern: one tab in the tab order, the arrow
 * keys, Home and End move between them and open the one they reach. Each
 * item's panel is the slot named by its `slot`.
 */

export interface AppTabsItem {
  label: string;
  icon?: string;
  slot: string;
}

const props = defineProps<{ items: AppTabsItem[]; contentClass?: string }>();

const selected = ref(0);
const baseId = useId();
const tabId = (i: number) => `${baseId}-tab-${i}`;
const panelId = `${baseId}-panel`;

const list = useTemplateRef('list');
// In order, which a v-for's template ref array doesn't promise.
const tabs = () => [
  ...(list.value?.querySelectorAll<HTMLElement>('[role=tab]') ?? []),
];

// The pill under the selected tab. Set on a select or a resize, not reactive
// to layout otherwise.
const indicator = ref<Record<string, string>>({});
function place() {
  const tab = tabs()[selected.value];
  if (!tab) return;
  indicator.value = {
    width: `${tab.offsetWidth}px`,
    translate: `${tab.offsetLeft}px`,
  };
}
onMounted(place);
useResizeObserver(list, place);

function select(i: number) {
  selected.value = i;
  void nextTick(place);
}

function onKeydown(e: KeyboardEvent) {
  const count = props.items.length;
  const current = selected.value;
  const next = {
    ArrowRight: (current + 1) % count,
    ArrowLeft: (current - 1 + count) % count,
    Home: 0,
    End: count - 1,
  }[e.key];
  if (next === undefined) return;
  e.preventDefault();
  select(next);
  tabs()[next]?.focus();
}
</script>
