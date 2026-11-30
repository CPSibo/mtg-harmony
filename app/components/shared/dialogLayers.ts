import { computed, shallowRef, triggerRef } from 'vue';

/** An open `AppDialog`, in the order they opened. */
export interface DialogLayer {
  modal: boolean;
  dialog: HTMLElement;
  /** The element inside the dialog that menus and toasts portal into. */
  layer: HTMLElement;
}

// Few entries, replaced in place: a shallowRef, triggered by hand (AGENTS.md).
const layers = shallowRef<DialogLayer[]>([]);

export function pushLayer(entry: DialogLayer) {
  layers.value.push(entry);
  triggerRef(layers);
}

export function removeLayer(entry: DialogLayer) {
  const i = layers.value.indexOf(entry);
  if (i < 0) return;
  layers.value.splice(i, 1);
  triggerRef(layers);
}

/** Whether `entry` is the dialog opened last, so Escape is its to take. */
export const isTopLayer = (entry: DialogLayer) => layers.value.at(-1) === entry;

/** Whether `node` is in a dialog opened after `entry`'s, such as its own child window. */
export function isInLayerAbove(entry: DialogLayer, node: Node) {
  const i = layers.value.indexOf(entry);
  return layers.value.slice(i + 1).some((above) => above.dialog.contains(node));
}

/**
 * The layer of the modal dialog opened last, or null. A modal dialog is in
 * the browser's top layer and makes the rest of the page inert, so the
 * toasts move into it while it's open, to be seen and clicked (#305).
 */
export const topModalLayer = computed(
  () => layers.value.filter((entry) => entry.modal).at(-1)?.layer ?? null,
);
