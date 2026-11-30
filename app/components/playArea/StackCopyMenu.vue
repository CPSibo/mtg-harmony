<template>
  <!-- No trigger of its own: `open` anchors it to the stack's Copy button. -->
  <UDropdownMenu
    :open="isOpen"
    :items="items"
    :content="content"
    size="xl"
    @update:open="setOpen"
  />
</template>

<script setup lang="ts">
import UDropdownMenu from '@nuxt/ui/components/DropdownMenu.vue';
import type { DropdownMenuItem } from '@nuxt/ui';
import { ref } from 'vue';
import type { CopyMode } from '~/features/battlefield';
import { useCopyAnimation } from '~/features/castAnimation';
import { cardsLabel, useActionToast } from '~/composables/useActionToast';
import type { BoardCard } from '~/types/PlayArea';

/**
 * The board's one copy menu (#302). A closed `UDropdownMenu` is about twenty
 * component instances, so the stacks share this one instead of each mounting
 * its own: a stack's Copy button asks the board to `open` it there.
 */

const copyCard = useCopyAnimation();
const actionToast = useActionToast();

/** The card the menu copies. Only read on select, so not reactive. */
let card: BoardCard | undefined;
/** The Copy button the menu hangs from, and gives focus back to. */
let button: HTMLElement | undefined;
const isOpen = ref(false);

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
const items: DropdownMenuItem[] = [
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
 * Where the menu hangs: whichever Copy button opened it. One object from the
 * start, since Reka forwards only the props it was first given, so a
 * `reference` that starts out undefined is dropped for good.
 */
const reference = {
  getBoundingClientRect: () => button?.getBoundingClientRect() ?? new DOMRect(),
  get contextElement() {
    return button;
  },
};

const content = {
  align: 'start' as const,
  side: 'bottom' as const,
  reference,
  // With no trigger, Reka has nothing to give focus back to.
  onCloseAutoFocus: (event: Event) => {
    event.preventDefault();
    button?.focus();
  },
};

/**
 * Marks the button as a trigger would be marked. The menu renders in a portal, so
 * opening it ends the stack's hover; `data-menu-open` keeps the stack's actions
 * showing, or the menu's anchor would be hidden under it (#130). Set on the
 * element rather than through each stack's props, so stacks don't re-render.
 */
function mark(el: HTMLElement | undefined, open: boolean) {
  el?.setAttribute('aria-expanded', String(open));
  el?.parentElement?.toggleAttribute('data-menu-open', open);
}

function setOpen(open: boolean) {
  isOpen.value = open;
  if (!open) mark(button, false);
}

/** Opens the menu at a stack's Copy button, to copy `target`. */
function open(target: BoardCard, el: HTMLElement) {
  if (button !== el) mark(button, false);
  card = target;
  button = el;
  mark(el, true);
  isOpen.value = true;
}

defineExpose({ open });
</script>
