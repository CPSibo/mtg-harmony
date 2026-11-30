<template>
  <!-- The trigger, if any: the first element in the slot. Its clicks and
       keys bubble up to here. -->
  <span
    v-if="$slots.default"
    ref="trigger"
    class="contents"
    @pointerdown="onTriggerPointerDown"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
  >
    <slot />
  </span>

  <div
    :id="menuId"
    ref="panel"
    popover="auto"
    role="menu"
    tabindex="-1"
    :aria-label="label"
    :aria-labelledby="label ? undefined : labelledBy"
    :data-side="side"
    :class="[
      'app-menu',
      `app-menu-${size}`,
      raised && 'app-menu-raised',
      roomy && 'app-menu-roomy',
    ]"
    @beforetoggle="onToggle"
    @keydown="onMenuKeydown"
    @pointerleave="panel?.focus()"
  >
    <template v-if="isOpen">
      <div
        v-if="heading"
        class="app-menu-group"
        role="none"
      >
        <div
          class="app-menu-label"
          :data-color="heading.color"
        >
          <AppIcon
            v-if="heading.icon"
            :name="heading.icon"
            class="app-menu-icon"
          />
          <span class="truncate">{{ heading.label }}</span>
        </div>
      </div>
      <div
        v-for="(group, g) in groups"
        :key="g"
        class="app-menu-group"
        role="group"
      >
        <component
          :is="item.href ? 'a' : 'button'"
          v-for="item in group"
          :key="item.label"
          :role="item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'"
          :aria-checked="item.checked"
          :aria-disabled="item.disabled || undefined"
          :title="item.title"
          tabindex="-1"
          class="app-menu-item"
          :data-color="item.color === 'neutral' ? undefined : item.color"
          v-bind="
            item.href
              ? { href: item.href, target: '_blank', rel: 'noopener' }
              : { type: 'button' }
          "
          @click="select(item, $event)"
          @pointermove="focusItem($event)"
        >
          <AppIcon
            v-if="item.icon"
            :name="item.icon"
            class="app-menu-icon"
          />
          <span class="truncate"
            >{{ item.label
            }}<span
              v-if="item.href"
              class="i-lucide-arrow-up-right inline-block size-3 align-top text-dimmed"
              aria-hidden="true"
          /></span>
          <span
            v-if="item.checked"
            class="i-lucide-check app-menu-icon app-menu-check"
            aria-hidden="true"
          />
          <span
            v-if="item.kbds?.length"
            class="app-menu-kbds"
          >
            <AppKbd
              v-for="kbd in item.kbds"
              :key="kbd"
              :value="kbd"
              :size="size === 'xl' ? 'lg' : 'md'"
            />
          </span>
        </component>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useEventListener } from '@vueuse/core';
import { nextTick, ref, useId, useTemplateRef, type Component } from 'vue';
import AppIcon from '~/components/shared/AppIcon';
import AppKbd from '~/components/shared/AppKbd';
import type { ButtonColor } from '~/components/shared/AppButton.vue';
import {
  positionMenu,
  type Align,
  type MenuPosition,
  type Side,
} from '~/utils/positionMenu';

/**
 * The app's menu (#306), on the Popover API: the top layer, above an open
 * modal, and light dismiss. It follows the ARIA menu pattern: the arrow keys,
 * Home and End move through the items, a letter jumps to the next item
 * starting with it, Escape closes it, and focus goes back to the trigger.
 *
 * It opens from the element in its slot, or with `open()`: at an element (a
 * trigger shared by many, such as the stacks' Copy buttons) or at a point,
 * as a context menu. Items render only while it's open.
 */

export interface AppMenuItem {
  label: string;
  /** A Lucide class, e.g. `i-lucide-copy`, or a component to draw. */
  icon?: string | Component;
  color?: ButtonColor;
  /** Shortcut keys to show after the label, as `AppKbd` values. */
  kbds?: string[];
  /** An external URL: the item is a link that opens in a new tab. */
  href?: string;
  /**
   * Set, it's a checkbox (#309): checked or not, with a check mark, and the
   * menu stays open when it's toggled.
   */
  checked?: boolean;
  /**
   * Listed but does nothing (#110): still focusable, so its `title` can say
   * why, as the app's disabled controls do.
   */
  disabled?: boolean;
  /** A tooltip, such as why it's disabled. */
  title?: string;
  onSelect?: () => void;
}

const props = withDefaults(
  defineProps<{
    groups: AppMenuItem[][];
    /** A heading above the items, not an item itself. */
    heading?: { label: string; icon?: string; color?: ButtonColor };
    /** The menu's name, when it has no trigger to be named after. */
    label?: string;
    size?: 'md' | 'xl';
    side?: Side;
    align?: Align;
    offset?: number;
    /** Raised a step off the board, for a menu over it. */
    raised?: boolean;
    /** Items about 48px tall, for a finger (#237). */
    roomy?: boolean;
  }>(),
  {
    heading: undefined,
    label: undefined,
    size: 'md',
    side: 'bottom',
    align: 'start',
    offset: 8,
  },
);

const emit = defineEmits<{ 'update:open': [open: boolean] }>();

const menuId = useId();
const triggerId = useId();
const trigger = useTemplateRef('trigger');
const panel = useTemplateRef('panel');
const isOpen = ref(false);
/** The trigger's id, which names the menu. */
const labelledBy = ref<string>();

/** What it hangs from: an element, or a point in the viewport. */
let anchor: HTMLElement | { x: number; y: number } | undefined;
/** Where focus goes back to when it closes. */
let returnTo: HTMLElement | null = null;
/** Whether a press on the trigger came while it was open, and closed it. */
let pressedWhileOpen = false;
/** When a press outside last closed it, and what it hung from then. */
let dismissed: { at: number; anchor: typeof anchor } | undefined;

const triggerEl = () =>
  (trigger.value?.firstElementChild as HTMLElement | null) ?? null;

/** Marks the trigger as one, the way a menu button is. */
function markTrigger(open: boolean) {
  const el = triggerEl();
  if (!el) return;
  el.id ||= triggerId;
  labelledBy.value = el.id;
  el.setAttribute('aria-haspopup', 'menu');
  el.setAttribute('aria-controls', menuId);
  el.setAttribute('aria-expanded', String(open));
}

const items = () =>
  Array.from(
    panel.value?.querySelectorAll<HTMLElement>(
      '[role=menuitem], [role=menuitemcheckbox]',
    ) ?? [],
  );

function place() {
  const el = panel.value;
  if (!el || !anchor) return;
  el.style.maxHeight = '';
  const placed: MenuPosition = positionMenu({
    anchor:
      anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : anchor,
    menu: { width: el.offsetWidth, height: el.offsetHeight },
    viewport: {
      width: document.documentElement.clientWidth,
      height: document.documentElement.clientHeight,
    },
    side: props.side,
    align: props.align,
    offset: props.offset,
  });
  el.style.left = `${placed.x}px`;
  el.style.top = `${placed.y}px`;
  el.style.maxHeight = `${placed.maxHeight}px`;
  el.dataset.side = placed.side;
}

/**
 * Opens the menu at `at`, or at the trigger. `focus` says what gets focus:
 * the first or last item, as from the keyboard, or the menu itself, as from
 * a pointer, so the arrow keys still work but nothing shows highlighted.
 */
async function open(
  at?: HTMLElement | { x: number; y: number },
  focus: 'first' | 'last' | 'menu' = 'menu',
) {
  // A press on the element it hangs from closed it, before this click:
  // the click toggles it closed rather than opening it again.
  if (
    at instanceof HTMLElement &&
    dismissed?.anchor === at &&
    performance.now() - dismissed.at < 500
  ) {
    dismissed = undefined;
    return;
  }
  anchor = at ?? triggerEl() ?? undefined;
  if (!anchor) return;
  returnTo =
    anchor instanceof HTMLElement
      ? anchor
      : (document.activeElement as HTMLElement | null);
  isOpen.value = true;
  await nextTick();
  const el = panel.value;
  if (!el || !isOpen.value) return;
  if (!shown) el.showPopover();
  shown = true;
  place();
  markTrigger(true);
  emit('update:open', true);
  const list = items();
  (focus === 'first' ? list[0] : focus === 'last' ? list.at(-1) : el)?.focus({
    preventScroll: true,
  });
}

/** Whether the popover is showing, as `:popover-open` would say. */
let shown = false;
/** Whether it's closing through `close`, not by light dismiss. */
let closing = false;

/** Closes it; `refocus` gives focus back to what opened it. */
function close(refocus = true) {
  const el = panel.value;
  closing = true;
  if (shown) el?.hidePopover();
  else if (isOpen.value) closed();
  closing = false;
  if (refocus) returnTo?.focus({ preventScroll: true });
}

/** After it's closed, however that happened: light dismiss included. */
function closed() {
  if (!isOpen.value) return;
  dismissed = closing ? undefined : { at: performance.now(), anchor };
  isOpen.value = false;
  markTrigger(false);
  emit('update:open', false);
}

// `beforetoggle`, not `toggle`: it fires at once, so `closing` is still set.
function onToggle(e: Event) {
  if ((e as ToggleEvent).newState !== 'closed') return;
  shown = false;
  closed();
}

// A resize moves it. A pan or a pinch starts with a press outside, which
// closes it; a wheel zoom doesn't, so the wheel outside it closes it too.
useEventListener(window, 'resize', () => {
  if (isOpen.value) place();
});
useEventListener(
  window,
  'wheel',
  (e: WheelEvent) => {
    if (isOpen.value && !panel.value?.contains(e.target as Node)) close(false);
  },
  { capture: true, passive: true },
);

function onTriggerPointerDown() {
  // Light dismiss closes it on this press, before the click: the click
  // mustn't open it again.
  pressedWhileOpen = isOpen.value;
}

function onTriggerClick(e: MouseEvent) {
  if (!triggerEl()?.contains(e.target as Node)) return;
  if (pressedWhileOpen || isOpen.value) {
    pressedWhileOpen = false;
    close(false);
    return;
  }
  // `detail` is 0 for a click from Enter or Space.
  void open(undefined, e.detail === 0 ? 'first' : 'menu');
}

function onTriggerKeydown(e: KeyboardEvent) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault();
  void open(undefined, e.key === 'ArrowDown' ? 'first' : 'last');
}

function focusItem(e: PointerEvent) {
  if (e.pointerType === 'touch') return;
  const el = e.currentTarget as HTMLElement;
  if (document.activeElement !== el) el.focus({ preventScroll: true });
}

function select(item: AppMenuItem, e: MouseEvent) {
  // A link opens itself, in a new tab.
  if (!item.href || item.disabled) e.preventDefault();
  if (item.disabled) return;
  if (item.checked !== undefined) {
    item.onSelect?.();
    return;
  }
  // Closed first, focus back on the trigger, so a dialog the item opens
  // gives focus back there too.
  close();
  item.onSelect?.();
}

// Typeahead: letters typed within half a second of each other.
let typed = '';
let typedAt = 0;

function typeahead(key: string, list: HTMLElement[], current: number) {
  const now = performance.now();
  typed = now - typedAt > 500 ? key : typed + key;
  typedAt = now;
  // One letter pressed again moves on to the next item with it.
  const search = typed.split('').every((c) => c === typed[0])
    ? typed[0]!
    : typed;
  const from = search.length === 1 ? current + 1 : Math.max(current, 0);
  for (let i = 0; i < list.length; i++) {
    const item = list[(from + i) % list.length]!;
    if (item.textContent?.trim().toLowerCase().startsWith(search)) return item;
  }
}

function onMenuKeydown(e: KeyboardEvent) {
  // The app's own shortcuts listen on the window: keep the menu's keys.
  e.stopPropagation();
  const list = items();
  const current = list.indexOf(document.activeElement as HTMLElement);
  let next: HTMLElement | undefined;
  switch (e.key) {
    case 'ArrowDown':
      next = list[(current + 1) % list.length];
      break;
    case 'ArrowUp':
      next = list[(current - 1 + list.length) % list.length];
      break;
    case 'Home':
    case 'PageUp':
      next = list[0];
      break;
    case 'End':
    case 'PageDown':
      next = list.at(-1);
      break;
    case 'Escape':
      e.preventDefault();
      close();
      return;
    case 'Tab':
      // Focus moves on as usual; the menu doesn't hold it.
      close(false);
      return;
    case 'Enter':
    case ' ':
      e.preventDefault();
      list[current]?.click();
      return;
    default:
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
        next = typeahead(e.key.toLowerCase(), list, current);
  }
  if (!next) return;
  e.preventDefault();
  next.focus({ preventScroll: false });
}

defineExpose({ open, close, isOpen: () => isOpen.value });
</script>
