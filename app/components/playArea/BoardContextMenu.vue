<template>
  <!-- The board decides when the menu opens (see `createMenuGesture`), then
       opens it here at a point. -->
  <AppMenu
    ref="menu"
    :groups="groups"
    label="Board"
    :size="bigMenus ? 'xl' : 'md'"
    :roomy="bigMenus"
    raised
  />
</template>

<script setup lang="ts">
import type { Position } from '@vueuse/core';
import { computed, useTemplateRef } from 'vue';
import AppMenu from '~/components/shared/AppMenu.vue';
import { useBattlefieldStore } from '~/features/battlefield';
import { boardMenuGroups } from '~/features/battlefield/contextMenu';
import {
  commandKbds,
  commandLabel,
  useWidgetRegistry,
} from '~/features/widgets';
import { useSmallScreen } from '~/composables/useSmallScreen';
import { useInputModeStore } from '~/stores/inputMode';

const battlefield = useBattlefieldStore();
const registry = useWidgetRegistry();
const inputMode = useInputModeStore();
const smallScreen = useSmallScreen();
const menu = useTemplateRef('menu');

// Big enough for a finger, as the selection bar's menus (#237).
const bigMenus = computed(() => inputMode.isTouch || smallScreen.value);

/** The board point the menu opened at, for Cast here. Read only on select. */
let at: Position | undefined;

const groups = computed(() =>
  boardMenuGroups(registry.allCommands).map((group) =>
    group.map(({ cmd, label }) => ({
      label: label ?? commandLabel(cmd),
      icon: cmd.icon,
      kbds: commandKbds(cmd),
      onSelect: () => registry.run(cmd, undefined, at),
    })),
  ),
);

/**
 * Opens the menu at a screen point. From the keyboard, the first item takes
 * focus, as the menu pattern has it.
 */
function open(screen: Position, fromKeyboard = false) {
  at = battlefield.boardPointFromScreen(screen) ?? undefined;
  void menu.value?.open(screen, fromKeyboard ? 'first' : 'menu');
}

defineExpose({ open, isOpen: () => menu.value?.isOpen() ?? false });
</script>
