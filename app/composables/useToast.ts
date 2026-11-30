import { markRaw, shallowRef, type Component } from 'vue';
import type {
  ButtonColor,
  ButtonVariant,
} from '~/components/shared/AppButton.vue';

/** A button on a toast. Clicking it runs `onClick` and closes the toast. */
export interface ToastAction {
  label: string;
  icon?: string;
  /** The toast's own color unless given. */
  color?: ButtonColor;
  variant?: ButtonVariant;
  onClick?: () => void;
}

export interface Toast {
  /** Adding a toast under an id already showing bumps that one instead. */
  id?: string;
  title?: string;
  description?: string;
  /** A Lucide class, e.g. `i-lucide-copy`, or a component to draw. */
  icon?: string | Component;
  color?: ButtonColor;
  /** In milliseconds, 5000 unless given; 0 stays until closed. */
  duration?: number;
  /** Whether it has a Close button. */
  close?: boolean;
  actions?: ToastAction[];
}

/** A toast on screen. */
export interface ShownToast extends Toast {
  id: string;
  /** How often it has been added again: it pulses and its time restarts. */
  bumps: number;
}

const MAX = 5;

// Few entries, replaced whole on each change: a shallowRef (AGENTS.md).
const toasts = shallowRef<readonly ShownToast[]>([]);

let nextId = 0;

function add(toast: Toast): ShownToast {
  const id = toast.id ?? `toast-${++nextId}`;
  const icon =
    toast.icon && typeof toast.icon !== 'string'
      ? markRaw(toast.icon)
      : toast.icon;
  const existing = toasts.value.find((t) => t.id === id);
  const shown: ShownToast = {
    ...toast,
    id,
    icon,
    bumps: existing ? existing.bumps + 1 : 0,
  };
  toasts.value = existing
    ? toasts.value.map((t) => (t === existing ? shown : t))
    : [...toasts.value, shown].slice(-MAX);
  return shown;
}

function remove(id: string) {
  toasts.value = toasts.value.filter((t) => t.id !== id);
}

function clear() {
  toasts.value = [];
}

/**
 * The app's toasts (#308), shown by `AppToaster`. Module state, so any code
 * can toast, in or out of a component.
 */
export function useToast() {
  return { toasts, add, remove, clear };
}
