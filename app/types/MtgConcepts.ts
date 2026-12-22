import type { Modifier } from '~/types/PlayArea';

/**
 * Every counter and keyword a card can carry, in menu order. Saved cards
 * store only the `key` (#155), so a name or mana-font class can change here
 * without leaving saved cards stale. Keys never change once shipped.
 */
export const MODIFIERS = [
  // Counters. +1/+1 and -1/-1 counters cancel out, so a card has one kind or
  // the other: `plus-one` holds both as a signed count, negative for -1/-1
  // counters (#263). See PT_COUNTERS.
  {
    key: 'plus-one',
    name: '+1/+1 and -1/-1',
    symbol: 'ms ms-counter-plus',
  },
  { key: 'loyalty', name: 'Loyalty', symbol: 'ms ms-counter-loyalty' },
  // Battles' defense (#272), drawn on the card like loyalty.
  { key: 'defense', name: 'Defense', symbol: 'ms ms-defense', counter: true },
  { key: 'charge', name: 'Charge', symbol: 'ms ms-counter-charge' },
  { key: 'shield', name: 'Shield', symbol: 'ms ms-counter-shield' },
  { key: 'poison', name: 'Poison', symbol: 'ms ms-counter-skull' },
  { key: 'lore', name: 'Lore', symbol: 'ms ms-counter-lore' },
  // Levelers' level counters (#273). mana-font's leveler symbol reads badly
  // at badge size, so levels are Lucide chevrons, a rank.
  {
    key: 'level',
    name: 'Level',
    symbol: 'i-lucide-chevrons-up',
    counter: true,
  },
  { key: 'stun', name: 'Stun', symbol: 'ms ms-counter-stun' },
  // Being goaded is a state, not a counter, whatever the symbol's name (#342).
  {
    key: 'goad',
    name: 'Goad',
    symbol: 'ms ms-counter-goad',
    counter: false,
  },
  // Preparation cards' spell can be cast while prepared (#146). Mana has no
  // prepared symbol; Learn's book suits the Strixhaven cards.
  { key: 'prepared', name: 'Prepared', symbol: 'ms ms-ability-learn' },
  // A Class's level and a solved Case are states, not counters (#273).
  { key: 'class-level', name: 'Class level', symbol: 'i-lucide-chevrons-up' },
  // mana-font has no check, so Solved is a Lucide icon too (ModifierSymbol).
  { key: 'solved', name: 'Solved', symbol: 'i-lucide-check' },

  // Keyword abilities
  { key: 'flying', name: 'Flying', symbol: 'ms ms-ability-flying' },
  { key: 'haste', name: 'Haste', symbol: 'ms ms-ability-haste' },
  { key: 'trample', name: 'Trample', symbol: 'ms ms-ability-trample' },
  { key: 'vigilance', name: 'Vigilance', symbol: 'ms ms-ability-vigilance' },
  { key: 'deathtouch', name: 'Deathtouch', symbol: 'ms ms-ability-deathtouch' },
  { key: 'lifelink', name: 'Lifelink', symbol: 'ms ms-ability-lifelink' },
  { key: 'hexproof', name: 'Hexproof', symbol: 'ms ms-ability-hexproof' },
  {
    key: 'indestructible',
    name: 'Indestructible',
    symbol: 'ms ms-ability-indestructible',
  },
  {
    key: 'first-strike',
    name: 'First Strike',
    symbol: 'ms ms-ability-first-strike',
  },
  {
    key: 'double-strike',
    name: 'Double Strike',
    symbol: 'ms ms-ability-double-strike',
  },
  { key: 'menace', name: 'Menace', symbol: 'ms ms-ability-menace' },
  { key: 'reach', name: 'Reach', symbol: 'ms ms-ability-reach' },
  { key: 'decayed', name: 'Decayed', symbol: 'ms ms-ability-decayed' },
] as const satisfies readonly Modifier[];

export type ModifierKey = (typeof MODIFIERS)[number]['key'];

/**
 * The modifier holding a card's +1/+1 and -1/-1 counters as one signed
 * count: +4 is four +1/+1 counters, -2 two -1/-1 counters (#263). The key
 * predates the merge, so saved +1/+1 counters still load.
 */
export const PT_COUNTERS = 'plus-one' satisfies ModifierKey;

/** Every modifier but the P/T counters, which have a row of their own. */
export const OTHER_MODIFIERS = MODIFIERS.filter((m) => m.key !== PT_COUNTERS);

/** P/T counters as the card shows them: `+4/+4`, `-2/-2`, or '' for none. */
export function formatPtCounters(count: number): string {
  if (!count) return '';
  const sign = count > 0 ? '+' : '-';
  const n = Math.abs(count);
  return `${sign}${n}/${sign}${n}`;
}

/** P/T counters in words, for screen readers: `2 -1/-1 counters`. */
export function ptCountersLabel(count: number): string {
  const n = Math.abs(count);
  const kind = count < 0 ? '-1/-1' : '+1/+1';
  return `${n} ${kind} counter${n === 1 ? '' : 's'}`;
}

/** Whether `key`'s count may go below zero: only the P/T counters' can. */
export const isSigned = (key: ModifierKey) => key === PT_COUNTERS;

const byKey = new Map<string, Modifier>(MODIFIERS.map((m) => [m.key, m]));

/** The modifier with this key, or undefined for an unknown key. */
export function modifierByKey(key: string): Modifier | undefined {
  return byKey.get(key);
}

/**
 * Whether a modifier is a counter, which proliferate adds to (#222).
 * Keywords aren't, and nor are Prepared and Goad, states rather than counters.
 * One whose symbol doesn't tell (`ms-counter-`) says so with `counter`.
 */
export function isCounter(key: ModifierKey): boolean {
  const modifier = byKey.get(key)!;
  return modifier.counter ?? modifier.symbol.includes('ms-counter-');
}

export function isModifierKey(value: unknown): value is ModifierKey {
  return typeof value === 'string' && byKey.has(value);
}
