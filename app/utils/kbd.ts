// How a shortcut's keys are drawn (#309): Nuxt UI's `UKbd` table, so the
// palette and menus show the same symbols as before.

const SYMBOLS: Record<string, string> = {
  win: '⊞',
  command: '⌘',
  shift: '⇧',
  control: '⌃',
  option: '⌥',
  enter: '↵',
  delete: '⌦',
  backspace: '⌫',
  escape: 'Esc',
  tab: '⇥',
  capslock: '⇪',
  arrowup: '↑',
  arrowright: '→',
  arrowdown: '↓',
  arrowleft: '←',
  pageup: '⇞',
  pagedown: '⇟',
  home: '↖',
  end: '↘',
};

/** The modifiers, which differ on a Mac. `meta` is ⌘ there, Ctrl elsewhere. */
const MODIFIERS: Record<string, [mac: string, other: string]> = {
  meta: ['⌘', 'Ctrl'],
  ctrl: ['⌃', 'Ctrl'],
  alt: ['⌥', 'Alt'],
};

/** The label for one key of a shortcut, e.g. `meta` → `Ctrl` or `⌘`. */
export function kbdLabel(key: string, macOS: boolean): string {
  const modifier = MODIFIERS[key];
  if (modifier) return modifier[macOS ? 0 : 1];
  return SYMBOLS[key] ?? key;
}

export const isMacOS = () =>
  typeof navigator !== 'undefined' && /Macintosh;/.test(navigator.userAgent);
