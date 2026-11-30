<template>
  <!-- No trigger of its own: `open` anchors it to the stack's Copy button. -->
  <AppMenu
    ref="menu"
    :groups="[items]"
    label="Copy"
    size="xl"
    @update:open="setOpen"
  />
</template>

<script setup lang="ts">
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import { useTemplateRef } from 'vue';
import type { CopyMode } from '~/features/battlefield';
import { useCopyAnimation } from '~/features/castAnimation';
import { cardsLabel, useActionToast } from '~/composables/useActionToast';
import type { BoardCard } from '~/types/PlayArea';

/**
 * The board's one copy menu (#302). The stacks share this one instead of each
 * mounting its own: a stack's Copy button asks the board to `open` it there.
 */

const copyCard = useCopyAnimation();
const actionToast = useActionToast();
const menu = useTemplateRef('menu');

/** The card the menu copies. Only read on select, so not reactive. */
let card: BoardCard | undefined;
/** The Copy button the menu hangs from, and gives focus back to. */
let button: HTMLElement | undefined;

function copy(mode: CopyMode) {
  if (!card) return;
  copyCard(card, mode);
  actionToast(
    'selection.copy',
    `Copied ${cardsLabel([card])}`,
    'i-lucide-copy',
    true,
  );
}

// The same for every card, so built once.
const items: AppMenuItem[] = [
  {
    label: 'Copy card',
    icon: 'i-lucide-copy',
    onSelect: () => copy('card'),
    color: 'primary',
  },
  {
    label: 'Copy card + counters',
    icon: 'i-lucide-copy-plus',
    onSelect: () => copy('counters'),
  },
  {
    label: 'Copy everything',
    icon: 'i-lucide-square-stack',
    onSelect: () => copy('stack'),
  },
];

/**
 * Marks the button as a trigger would be marked. `data-menu-open` keeps the
 * stack's actions showing while the pointer is on the menu, or the menu's
 * anchor would be hidden under it (#130). Set on the element rather than
 * through each stack's props, so stacks don't re-render.
 */
function mark(el: HTMLElement | undefined, open: boolean) {
  el?.setAttribute('aria-expanded', String(open));
  el?.parentElement?.toggleAttribute('data-menu-open', open);
}

function setOpen(open: boolean) {
  if (!open) mark(button, false);
}

/** Opens the menu at a stack's Copy button, to copy `target`. */
function open(target: BoardCard, el: HTMLElement) {
  if (button !== el) mark(button, false);
  card = target;
  button = el;
  mark(el, true);
  void menu.value?.open(el);
}

defineExpose({ open });
</script>
