import { useEventListener } from '@vueuse/core';
import { topModalLayer } from '~/components/shared/dialogLayers';

/**
 * The app's keyboard shortcuts (#308), in Nuxt UI's `defineShortcuts` syntax:
 * `'/'` is one key, `'b-a'` a chord of two keys pressed one after the other
 * (within 800 ms), `'meta_shift_z'` a key with modifiers. `meta` is Ctrl off
 * a Mac, and Space is `space`. Keys typed into a field are its own, and none
 * run while a modal dialog covers the page (#341). Returns the function that unregisters them.
 */
export function useShortcuts(
  config: Record<string, (e: KeyboardEvent) => void>,
) {
  const shortcuts = Object.entries(config).map(([key, handler]) => {
    const chord = key.length > 1 && key.includes('-') && !key.includes('_');
    const parts = key.toLowerCase().split(chord ? '-' : '_');
    const has = (...names: string[]) => names.some((n) => parts.includes(n));
    const meta = has('meta', 'command');
    return {
      handler,
      chord,
      key: chord ? parts.join('-') : parts.at(-1)!,
      meta: meta && MAC,
      ctrl: has('ctrl') || (meta && !MAC),
      shift: has('shift'),
      alt: has('alt', 'option'),
    };
  });

  // The last unmodified key, for chords.
  let last: { key: string; at: number } | null = null;

  return useEventListener(window, 'keydown', (e: KeyboardEvent) => {
    if (!e.key || topModalLayer.value || typing(document.activeElement))
      return void (last = null);
    const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    const now = Date.now();
    const pair =
      plain && last && now - last.at <= CHAIN_DELAY
        ? `${last.key}-${key}`
        : null;
    last = plain ? { key, at: now } : null;

    const match = shortcuts.find((s) =>
      s.chord
        ? s.key === pair
        : s.key === key &&
          s.meta === e.metaKey &&
          s.ctrl === e.ctrlKey &&
          s.alt === e.altKey &&
          // Shift only counts where it changes nothing else: on letters, or
          // with Ctrl or Cmd. `/` is Shift+7 on some keyboards.
          (!(/^[a-z]$/.test(key) || s.shift || e.metaKey || e.ctrlKey) ||
            s.shift === e.shiftKey),
    );
    if (!match) return;
    if (match.chord) last = null;
    e.preventDefault();
    match.handler(e);
  });
}

const CHAIN_DELAY = 800;
const MAC = /Macintosh;|iPhone|iPad/.test(navigator.userAgent);

/** Whether `el` takes typing: a text field or editable text. */
function typing(el: Element | null) {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.isContentEditable ||
    el.contentEditable === 'true' ||
    el.contentEditable === 'plaintext-only'
  );
}
