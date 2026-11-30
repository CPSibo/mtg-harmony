import type { MotifKey } from '../colors';

/** A look for the board background's emblems (#250). */
export type EmblemStyle =
  | 'deco'
  | 'stars'
  | 'knot'
  | 'stone'
  | 'brushed'
  | 'manaOutline'
  | 'manaTinted'
  | 'manaSolid'
  | 'manaCoin';

type Draw = (key: MotifKey) => string;

/** A drawer from a table of one emblem function per motif. */
const byKey =
  (table: Readonly<Record<MotifKey, () => string>>): Draw =>
  (key) =>
    table[key]();

interface EmblemStyleInfo {
  id: EmblemStyle;
  name: string;
  /** Imports the style's drawing code (#325). */
  load: () => Promise<Draw>;
}

/**
 * Every style, in the order the picker lists them. Each emblem is drawn in a
 * 200 × 200 box centered on (100, 100) as fills for the tile to color, and
 * none draws a solid outer circle: the lattice already rings each medallion.
 *
 * The drawing code loads on demand (#325): the board shows one style, and
 * only the picker needs them all.
 */
export const EMBLEM_STYLES: readonly EmblemStyleInfo[] = Object.freeze([
  {
    id: 'deco',
    name: 'Art deco',
    load: () => import('./deco').then((m) => byKey(m.DECO)),
  },
  {
    id: 'stars',
    name: 'Constellations',
    load: () => import('./stars').then((m) => byKey(m.STARS)),
  },
  {
    id: 'knot',
    name: 'Knotwork',
    load: () => import('./knot').then((m) => byKey(m.KNOT)),
  },
  {
    id: 'stone',
    name: 'Carved stone',
    load: () => import('./stone').then((m) => m.stone),
  },
  {
    id: 'brushed',
    name: 'Brushed line art',
    load: () => import('./brushed').then((m) => m.brushed),
  },
  {
    id: 'manaOutline',
    name: 'Mana symbols, outlined',
    load: () => import('./mana').then((m) => m.MANA.outline),
  },
  {
    id: 'manaTinted',
    name: 'Mana symbols, colored outline',
    load: () => import('./mana').then((m) => m.MANA.tinted),
  },
  {
    id: 'manaSolid',
    name: 'Mana symbols, solid',
    load: () => import('./mana').then((m) => m.MANA.solid),
  },
  {
    id: 'manaCoin',
    name: 'Mana symbols, coin',
    load: () => import('./mana').then((m) => m.MANA.coin),
  },
]);

export const DEFAULT_EMBLEM_STYLE: EmblemStyle = 'manaTinted';

export const isEmblemStyle = (v: unknown): v is EmblemStyle =>
  EMBLEM_STYLES.some((s) => s.id === v);

export const emblemStyleName = (style: EmblemStyle) =>
  EMBLEM_STYLES.find((s) => s.id === style)!.name;

const drawers = new Map<EmblemStyle, Draw>();

/** Loads the drawing code for `styles`, every style by default (#325). */
export async function loadEmblemStyles(
  styles: readonly EmblemStyle[] = EMBLEM_STYLES.map((s) => s.id),
): Promise<void> {
  await Promise.all(
    styles.map(async (id) => {
      if (drawers.has(id)) return;
      const draw = await EMBLEM_STYLES.find((s) => s.id === id)!.load();
      drawers.set(id, draw);
    }),
  );
}

const bodies = new Map<string, string>();

/**
 * An emblem's SVG, as paths and circles without a fill, for a `<g>` to
 * color. Some styles weave or brush every path, which takes a while, so each
 * emblem is drawn once and kept. Load its style first (`loadEmblemStyles`).
 */
export function emblemBody(style: EmblemStyle, key: MotifKey): string {
  const id = `${style}:${key}`;
  let body = bodies.get(id);
  if (body === undefined) {
    const draw = drawers.get(style);
    if (!draw) throw new Error(`Emblem style ${style} isn't loaded yet.`);
    body = draw(key);
    bodies.set(id, body);
  }
  return body;
}
