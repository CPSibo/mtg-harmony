<template>
  <!-- In the body, like the overlays it replaces: a non-modal window isn't
       in the top layer, so no transformed ancestor may hold it. -->
  <Teleport to="body">
    <dialog
      v-if="rendered"
      ref="dialog"
      v-bind="$attrs"
      :role="role"
      :aria-labelledby="hasTitle ? titleId : undefined"
      :aria-describedby="hasDescription ? descriptionId : undefined"
      :class="classes"
      @cancel.prevent="dismiss"
      @close="onNativeClose"
      @pointerdown="onPointerDown"
      @click="onClick"
    >
      <template v-if="$slots.content">
        <div
          v-if="hasTitle || hasDescription"
          class="sr-only"
        >
          <h2
            v-if="hasTitle"
            :id="titleId"
          >
            <slot name="title">{{ title }}</slot>
          </h2>
          <p
            v-if="hasDescription"
            :id="descriptionId"
          >
            <slot name="description">{{ description }}</slot>
          </p>
        </div>
        <slot
          name="content"
          :close="requestClose"
        />
      </template>

      <template v-else>
        <div
          v-if="hasHeader"
          data-slot="header"
          :class="['app-dialog-header', ui?.header]"
        >
          <slot
            name="header"
            :close="requestClose"
          >
            <div
              v-if="hasTitle || hasDescription"
              data-slot="wrapper"
              :class="ui?.wrapper"
            >
              <h2
                v-if="hasTitle"
                :id="titleId"
                data-slot="title"
                :class="['app-dialog-title', ui?.title]"
              >
                <slot name="title">{{ title }}</slot>
              </h2>
              <p
                v-if="hasDescription"
                :id="descriptionId"
                data-slot="description"
                :class="['app-dialog-description', ui?.description]"
              >
                <slot name="description">{{ description }}</slot>
              </p>
            </div>

            <!-- A button of the dialog's own that closes it. -->
            <div
              v-if="$slots.close"
              class="contents"
              @click="requestClose"
            >
              <slot name="close" />
            </div>
            <AppButton
              v-else-if="close"
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              aria-label="Close"
              data-slot="close"
              :class="['app-dialog-close', ui?.close]"
              @click="requestClose"
            />
          </slot>
        </div>

        <div
          v-if="$slots.body"
          data-slot="body"
          :class="['app-dialog-body', ui?.body]"
        >
          <slot
            name="body"
            :close="requestClose"
          />
        </div>

        <div
          v-if="$slots.footer"
          data-slot="footer"
          :class="['app-dialog-footer', ui?.footer]"
        >
          <slot
            name="footer"
            :close="requestClose"
          />
        </div>
      </template>

      <!-- Where menus inside it and, for a modal, the toasts portal to. Last,
           so they paint above everything in the dialog: its icons are masks,
           which stack like positioned elements, in tree order. -->
      <div
        ref="layer"
        data-slot="layer"
        class="contents"
      />
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import { portalTargetInjectionKey } from '@nuxt/ui/composables';
import { useEventListener } from '@vueuse/core';
import {
  computed,
  nextTick,
  onBeforeUnmount,
  provide,
  ref,
  useId,
  useSlots,
  useTemplateRef,
  watch,
} from 'vue';
import AppButton from '~/components/shared/AppButton.vue';
import {
  isTopLayer,
  isInLayerAbove,
  pushLayer,
  removeLayer,
  type DialogLayer,
} from './dialogLayers';

/**
 * The app's modal, slideover and non-modal window (#305), on a native
 * `<dialog>`. Modal, it opens with `showModal()`: the top layer, a natively
 * inert page behind it, Escape through `cancel`, and focus back to the
 * opener on close. Its content mounts only while it's open, so a closed one
 * costs one component. Props, slots and `ui` keys follow Nuxt UI's `UModal`.
 */

defineOptions({ inheritAttrs: false });

type ClassValue = string | false | null | undefined | ClassValue[];

const props = withDefaults(
  defineProps<{
    title?: string;
    description?: string;
    /** Shows the header's close button. */
    close?: boolean;
    fullscreen?: boolean;
    /** The whole window scrolls, rather than only its body. */
    scrollable?: boolean;
    /**
     * False: a window beside the board, which stays usable (`show()`), and
     * an outside press or Escape closes it when it's dismissible.
     */
    modal?: boolean;
    /** False: only its own buttons close it, not Escape or a press outside. */
    dismissible?: boolean;
    /** A slideover along that side of the screen. */
    side?: 'left' | 'right';
    /** `alertdialog` for confirms. */
    role?: 'dialog' | 'alertdialog';
    /**
     * False: closing never moves focus, as when it closes to let a command it
     * ran open another window, which focus leaving would close.
     */
    returnFocus?: boolean;
    /** Classes per part, as `UModal`'s `ui`; they win over the defaults. */
    ui?: Partial<
      Record<
        | 'content'
        | 'header'
        | 'wrapper'
        | 'title'
        | 'description'
        | 'close'
        | 'body'
        | 'footer',
        ClassValue
      >
    >;
  }>(),
  {
    title: undefined,
    description: undefined,
    close: true,
    modal: true,
    dismissible: true,
    side: undefined,
    role: 'dialog',
    returnFocus: true,
    ui: undefined,
  },
);

const open = defineModel<boolean>('open', { default: false });

const emit = defineEmits<{
  'after:enter': [];
  'after:leave': [];
}>();

const slots = useSlots();
const hasTitle = computed(() => !!props.title || !!slots.title);
const hasDescription = computed(
  () => !!props.description || !!slots.description,
);
const hasHeader = computed(
  () =>
    !!slots.header ||
    hasTitle.value ||
    hasDescription.value ||
    props.close ||
    !!slots.close,
);

const titleId = useId();
const descriptionId = useId();

const classes = computed(() => [
  'app-dialog',
  props.side
    ? ['app-dialog-side', `app-dialog-${props.side}`]
    : props.fullscreen
      ? 'app-dialog-fullscreen'
      : 'app-dialog-window',
  props.scrollable && 'app-dialog-scrollable',
  props.ui?.content,
]);

const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const layer = useTemplateRef<HTMLElement>('layer');

// Nuxt UI's menus, selects and tooltips inside portal here, not to the body:
// behind a modal dialog they'd be hidden and inert.
provide(
  portalTargetInjectionKey,
  computed(() => layer.value ?? 'body'),
);

/** Whether the dialog element and its content are in the page. */
const rendered = ref(false);
/** This dialog in the stack of open ones, while it's open. */
let entry: DialogLayer | null = null;
/** Counts opens and closes, so one overtaken by the next stops. */
let run = 0;
/** What had focus when it opened, to hand focus back to. */
let opener: HTMLElement | null = null;

function dropLayer() {
  if (entry) removeLayer(entry);
  entry = null;
}

/** Waits for the dialog's own transitions (and its backdrop's) to end. */
async function animationsOf(el: HTMLElement) {
  if (typeof el.getAnimations !== 'function') return;
  const own = el
    .getAnimations({ subtree: true })
    .filter((a) => (a.effect as KeyframeEffect | null)?.target === el);
  await Promise.allSettled(own.map((a) => a.finished));
}

watch(
  open,
  async (isOpen) => {
    const mine = ++run;
    if (isOpen) {
      if (!dialog.value?.open)
        opener =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      rendered.value = true;
      await nextTick();
      const el = dialog.value;
      if (!el || mine !== run) return;
      if (!el.open) {
        if (props.modal) el.showModal();
        else el.show();
      }
      if (!entry && layer.value) {
        entry = { modal: props.modal, layer: layer.value, dialog: el };
        pushLayer(entry);
      }
      await animationsOf(el);
      if (mine === run) emit('after:enter');
      return;
    }

    if (!rendered.value) return;
    const el = dialog.value;
    // The toasts move back to the body first.
    dropLayer();
    await nextTick();
    if (mine !== run) return;
    if (!props.returnFocus) blurInside(el);
    // Closed at once, so the page is usable while it fades out (dialog.css).
    // A modal `<dialog>` hands focus back to its opener itself; a non-modal
    // one only if focus is still inside it.
    el?.close();
    // Neither does when what had focus inside went away or was disabled,
    // dropping focus to the body (#229): hand it back then too.
    if (props.returnFocus && focusIsLost() && opener?.isConnected)
      opener.focus();
    opener = null;
    if (el) await animationsOf(el);
    if (mine !== run) return;
    rendered.value = false;
    emit('after:leave');
  },
  { immediate: true },
);

onBeforeUnmount(dropLayer);

const focusIsLost = () =>
  !document.activeElement || document.activeElement === document.body;

function blurInside(el: HTMLElement | null) {
  const active = document.activeElement;
  if (el && active instanceof HTMLElement && el.contains(active)) active.blur();
}

/** Asks the owner to close it (the model), when it may be dismissed. */
function requestClose() {
  open.value = false;
}

function dismiss() {
  if (props.dismissible) requestClose();
}

// `cancel` (Escape, or Android's back) is prevented in the template: the
// owner closes it, with its animation. A browser may still close it without
// asking (Chrome does on a second Escape with no click between); follow it.
function onNativeClose() {
  if (open.value && dialog.value && !dialog.value.open) requestClose();
}
/** A press on the dialog itself, outside its box: the backdrop. */
function onBackdrop(e: MouseEvent) {
  const el = dialog.value;
  if (!el || e.target !== el) return false;
  const box = el.getBoundingClientRect();
  return (
    e.clientX < box.left ||
    e.clientX > box.right ||
    e.clientY < box.top ||
    e.clientY > box.bottom
  );
}

// Light dismiss (Safari has no `closedby`): a click that both starts and
// ends on the backdrop, so a drag out of the window doesn't close it.
let pressedBackdrop = false;
function onPointerDown(e: PointerEvent) {
  pressedBackdrop = props.modal && onBackdrop(e);
}
function onClick(e: MouseEvent) {
  if (pressedBackdrop && onBackdrop(e)) dismiss();
  pressedBackdrop = false;
}

// A non-modal window closes on a press anywhere outside it, mouse or touch.
// In the capture phase, as the board cancels touches to pan (#135).
useEventListener(
  document,
  'pointerdown',
  (e: PointerEvent) => {
    const el = dialog.value;
    if (props.modal || !props.dismissible || !open.value || !el || !entry)
      return;
    const target = e.target;
    if (!(target instanceof Node) || !target.isConnected) return;
    if (el.contains(target) || isInLayerAbove(entry, target)) return;
    requestClose();
  },
  { capture: true, passive: true },
);

// Escape closes a non-modal window, when it's the one opened last.
useEventListener(document, 'keydown', (e: KeyboardEvent) => {
  if (e.key !== 'Escape' || e.defaultPrevented) return;
  if (props.modal || !props.dismissible || !open.value || !entry) return;
  if (isTopLayer(entry)) requestClose();
});
</script>
