<template>
  <!-- In the top row (#237). Off with nothing selected, it's only the
       selection mode button; on, or with a selection, the bar grows from it.
       Where the row has no room for it (below 1400px, with the search button
       in the middle), it opens as a tray under the row instead. -->
  <div
    class="selection-bar flex items-center rounded-md"
    :class="{
      'min-[1400px]:bg-elevated/90 min-[1400px]:ring min-[1400px]:ring-default min-[1400px]:shadow-lg min-[1400px]:pe-1':
        shown,
    }"
    :role="shown ? 'status' : undefined"
  >
    <LayoutSelectButton />
    <Transition name="selection-bar">
      <div
        v-if="shown"
        class="selection-bar-actions flex items-center gap-1 absolute end-0 top-full mt-3 rounded-md bg-elevated/90 ring ring-default shadow-lg p-1 min-[1400px]:static min-[1400px]:mt-0 min-[1400px]:bg-transparent min-[1400px]:ring-0 min-[1400px]:shadow-none min-[1400px]:p-0 min-[1400px]:ps-1"
      >
        <template
          v-for="cmd in buttons"
          :key="cmd.id"
        >
          <!-- A command with choices (Copy's modes) opens them as a menu. -->
          <AppMenu
            v-if="cmd.choices"
            :groups="[choiceItems(cmd)]"
            :size="bigMenus ? 'xl' : 'md'"
            align="center"
            :roomy="bigMenus"
          >
            <AppButton
              :icon="cmd.icon"
              color="neutral"
              variant="ghost"
              size="xl"
              :title="commandLabel(cmd)"
              :aria-label="commandLabel(cmd)"
            />
          </AppMenu>
          <AppButton
            v-else
            :icon="cmd.icon"
            color="neutral"
            variant="ghost"
            size="xl"
            :title="commandLabel(cmd)"
            :aria-label="commandLabel(cmd)"
            @click="registry.run(cmd)"
          />
        </template>
        <AppMenu
          v-if="menu.length"
          :groups="menu"
          :size="bigMenus ? 'xl' : 'md'"
          align="center"
          :roomy="bigMenus"
        >
          <AppButton
            icon="i-lucide-ellipsis"
            color="neutral"
            variant="ghost"
            size="xl"
            title="More"
            aria-label="More"
          />
        </AppMenu>
        <AppButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xl"
          title="Clear selection (Esc)"
          aria-label="Clear selection"
          @click="clear"
        />
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import AppButton from '~/components/shared/AppButton.vue';
import AppMenu, { type AppMenuItem } from '~/components/shared/AppMenu.vue';
import { computed } from 'vue';
import LayoutSelectButton from '~/components/layout/SelectButton.vue';
import { useSelectionStore } from '~/features/battlefield';
import {
  commandLabel,
  useWidgetRegistry,
  type WidgetCommand,
} from '~/features/widgets';
import { useInputModeStore } from '~/stores/inputMode';
import { useSmallScreen } from '~/composables/useSmallScreen';

const selection = useSelectionStore();
const inputMode = useInputModeStore();
const smallScreen = useSmallScreen();
/**
 * Menu entries big enough for a finger on touch or a small screen (#237):
 * the largest size, and about 48px tall.
 */
const bigMenus = computed(() => inputMode.isTouch || smallScreen.value);

const registry = useWidgetRegistry();

/**
 * Open in selection mode, or with anything selected, a lone tapped stack
 * included (#237): its actions are there whether or not the mode is on.
 */
const shown = computed(() => selection.mode || selection.size > 0);

// Selection commands that apply now, as the bar shows them.
const buttons = computed(() =>
  registry.selectionCommands.filter((c) => c.bar === 'button'),
);
const choiceItems = (cmd: WidgetCommand): AppMenuItem[] =>
  (cmd.choices ?? []).map((c) => ({
    label: c.label,
    icon: c.icon,
    onSelect: () => registry.run(cmd, c),
  }));
/**
 * The "More…" menu: the commands without choices, then a group of choices
 * for each command with them. Menus have no submenus (#306).
 */
const menu = computed(() => {
  const cmds = registry.selectionCommands.filter((c) => c.bar === 'menu');
  return [
    cmds
      .filter((c) => !c.choices)
      .map<AppMenuItem>((c) => ({
        label: commandLabel(c),
        icon: c.icon,
        onSelect: () => registry.run(c),
      })),
    ...cmds.filter((c) => c.choices).map(choiceItems),
  ].filter((group) => group.length);
});

/** Clears the selection and leaves selection mode. */
function clear() {
  selection.clear();
  selection.setMode(false);
}
</script>

<style scoped>
.selection-bar-enter-active,
.selection-bar-leave-active {
  transition:
    opacity 150ms ease-out,
    translate 150ms ease-out;
}

.selection-bar-enter-from,
.selection-bar-leave-to {
  opacity: 0;
  translate: 0 -0.5rem;
}

@media (prefers-reduced-motion: reduce) {
  .selection-bar-enter-active,
  .selection-bar-leave-active {
    transition: none;
  }
}
</style>
