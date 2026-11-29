import { nextTick } from 'vue';
import {
  flightKeyframes,
  flightTiming,
  graveyardKeyframes,
  revealKeyframes,
  sparkleAngles,
  type ScreenRect,
} from './keyframes';
import type { CastFlight, CastLanding } from './options';

export interface CastAnimationOptions {
  flight: CastFlight;
  landing: CastLanding;
  duration: number;
}

export interface CastSource {
  element: Element;
  rect: ScreenRect;
}

const COLOR = 'var(--ui-primary, #a78bfa)';

export function reducedMotion() {
  return (
    typeof matchMedia === 'function' &&
    matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function frame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

function fixedBox(rect: ScreenRect): Partial<CSSStyleDeclaration> {
  return {
    position: 'fixed',
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
    margin: '0',
    pointerEvents: 'none',
    zIndex: '1000',
  };
}

/** A fixed-position copy of `source` at `rect`, on top of everything. */
function makeFlyer(source: Element, rect: ScreenRect): HTMLElement {
  const flyer = source.cloneNode(true) as HTMLElement;
  flyer.removeAttribute('id');
  flyer.classList.remove('opacity-40');
  Object.assign(flyer.style, fixedBox(rect), {
    transformOrigin: 'top left',
    willChange: 'transform',
    filter: 'drop-shadow(0 12px 18px rgb(0 0 0 / 0.45))',
  });
  document.body.appendChild(flyer);
  return flyer;
}

/** A repeatable 0..1 jitter per sparkle, so the burst looks scattered. */
function jitter(i: number, salt: number) {
  const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Fine magic dust: many tiny bright specks that twinkle and drift down.
 * `ash` is gray and violet specks that drift up instead, for the graveyard.
 */
function sparkles(
  layer: HTMLElement,
  rect: ScreenRect,
  count = 32,
  spread = 0.8,
  tone: 'magic' | 'ash' = 'magic',
): Animation[] {
  const reach = Math.max(rect.width, rect.height) * spread;
  return sparkleAngles(count).map((base, i) => {
    const s = document.createElement('div');
    const size = 2 + Math.round(jitter(i, 1) * 2);
    const gold = jitter(i, 2) < 0.5;
    const [core, glow] =
      tone === 'ash'
        ? gold
          ? ['#c4b5fd', '#6d28d9']
          : ['#d4d4d8', '#52525b']
        : gold
          ? ['#fff3b0', '#ffd76a']
          : ['#ffffff', COLOR];
    Object.assign(s.style, {
      position: 'absolute',
      left: '50%',
      top: '50%',
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: '50%',
      background: core,
      boxShadow: `0 0 3px 1px ${glow}`,
      // Hidden outside the animation, so none lingers in the middle.
      opacity: '0',
    });
    layer.appendChild(s);
    const angle = base + (jitter(i, 3) - 0.5) * 0.4;
    const r = reach * (0.45 + jitter(i, 4) * 0.6);
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    const fall = (20 + jitter(i, 5) * 25) * (tone === 'ash' ? -1.5 : 1);
    const at = (t: number, drop: number) =>
      `translate(calc(-50% + ${x * t}px), calc(-50% + ${y * t + drop}px))`;
    return s.animate(
      [
        { transform: `${at(0, 0)} scale(0.5)`, opacity: 0 },
        { transform: `${at(0.55, 0)} scale(1.2)`, opacity: 1, offset: 0.25 },
        {
          transform: `${at(0.8, fall * 0.3)} scale(0.8)`,
          opacity: 0.3,
          offset: 0.5,
        },
        {
          transform: `${at(0.9, fall * 0.6)} scale(1)`,
          opacity: 1,
          offset: 0.65,
        },
        { transform: `${at(1, fall)} scale(0.4)`, opacity: 0 },
      ],
      {
        duration: 700 + jitter(i, 6) * 400,
        delay: jitter(i, 7) * 80,
        easing: 'cubic-bezier(0.15, 0.6, 0.35, 1)',
      },
    );
  });
}

/** Expanding outlines; `subtle` is one thin, faint ring. */
function rings(layer: HTMLElement, subtle = false): Animation[] {
  return (subtle ? [0] : [0, 140]).map((delay) => {
    const ring = document.createElement('div');
    Object.assign(ring.style, {
      position: 'absolute',
      inset: '0',
      borderRadius: '12px',
      border: `${subtle ? 2 : 3}px solid ${COLOR}`,
      boxShadow: `0 0 ${subtle ? 8 : 16}px ${COLOR}`,
      opacity: '0',
    });
    layer.appendChild(ring);
    return ring.animate(
      [
        { transform: 'scale(1)', opacity: subtle ? 0.55 : 0.9 },
        { transform: `scale(${subtle ? 1.35 : 1.6})`, opacity: 0 },
      ],
      { duration: subtle ? 600 : 700, delay, easing: 'ease-out' },
    );
  });
}

async function land(target: HTMLElement, landing: CastLanding) {
  const pop = target.animate(
    [{ scale: '1' }, { scale: '1.08', offset: 0.35 }, { scale: '1' }],
    { duration: 320, easing: 'ease-out' },
  );
  if (landing === 'none') {
    await pop.finished;
    return;
  }

  const rect = target.getBoundingClientRect();
  const layer = document.createElement('div');
  Object.assign(layer.style, fixedBox(rect));
  document.body.appendChild(layer);

  const effects =
    landing === 'sparkle'
      ? sparkles(layer, rect)
      : landing === 'ring'
        ? rings(layer)
        : [...rings(layer, true), ...sparkles(layer, rect)];

  await Promise.allSettled([pop, ...effects].map((a) => a.finished));
  layer.remove();
}

/** `inner`'s shape, as big as fits in `outer` and centered in it. */
export function fitInside(inner: ScreenRect, outer: ScreenRect): ScreenRect {
  const scale =
    inner.width && inner.height
      ? Math.min(outer.width / inner.width, outer.height / inner.height)
      : 1;
  const width = inner.width * scale;
  const height = inner.height * scale;
  return {
    x: outer.x + (outer.width - width) / 2,
    y: outer.y + (outer.height - height) / 2,
    width,
    height,
  };
}

/** How long a cast card takes to flip from its previewed aspect, in ms. */
const LANDING_FLIP_MS = 500;

/**
 * Flies a copy of `source` (where the card was shown, measured before its
 * window closed) onto the newly cast stack, then plays the landing effect.
 * Without a source (a drag-and-drop cast) only the landing plays.
 *
 * `landAs` is the card as it was previewed, when it's cast on another aspect
 * (#266): the card lands looking like that, then flips over to the aspect it
 * was cast on, whether it flew there or was dropped. Never throws: it's
 * decoration.
 */
export async function playCastAnimation(
  stackId: string,
  source: CastSource | null,
  options: CastAnimationOptions,
  landAs: CastSource | null = null,
) {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function')
    return;
  try {
    await nextTick();
    await frame();
    const target = document.querySelector<HTMLElement>(
      `[data-stack-id="${CSS.escape(stackId)}"] .primary-card`,
    );
    if (!target) return;
    const face = target.querySelector<HTMLElement>('.card-image-wrapper');
    // The previewed aspect lands on the card's face, keeping its own shape:
    // a battle's portrait back on its landscape front, for one.
    const landing =
      landAs && face
        ? fitInside(landAs.rect, face.getBoundingClientRect())
        : null;

    if (source && options.flight !== 'off') {
      const to = landing ?? target.getBoundingClientRect();
      const flyer = makeFlyer(source.element, source.rect);
      target.style.visibility = 'hidden';
      try {
        const { easing, landAt } = flightTiming(options.flight);
        const flight = flyer.animate(
          flightKeyframes(options.flight, source.rect, to),
          { duration: options.duration, easing, fill: 'forwards' },
        );
        // Land once the card is there rather than waiting out a still tail.
        await Promise.race([
          flight.finished,
          new Promise((resolve) =>
            setTimeout(resolve, options.duration * landAt),
          ),
        ]);
      } finally {
        flyer.remove();
        target.style.visibility = '';
      }
    }
    if (landAs && face && landing) {
      const shown = makeFlyer(landAs.element, landing);
      shown.style.transformOrigin = 'center';
      try {
        await playRevealAnimation(face, shown, LANDING_FLIP_MS);
      } finally {
        shown.remove();
      }
    }
    await land(target, options.landing);
  } catch {
    // Decoration only.
  }
}

/** The graveyard's spot on screen: a small card in the bottom-right corner. */
function graveyardSpot(): ScreenRect {
  const width = 24;
  const height = 34;
  return {
    x: window.innerWidth - 32 - width,
    y: window.innerHeight - 32 - height,
    width,
    height,
  };
}

/**
 * Sends a copy of `source` (where the card was shown, measured before its
 * window closed) spinning down into the bottom-right corner, where it
 * crumbles into ash (#175). Never throws: it's decoration.
 */
export async function playGraveyardAnimation(
  source: CastSource | null,
  duration: number,
) {
  if (
    !source ||
    reducedMotion() ||
    typeof Element.prototype.animate !== 'function'
  )
    return;
  try {
    const spot = graveyardSpot();
    const flyer = makeFlyer(source.element, source.rect);
    try {
      const flight = flyer.animate(graveyardKeyframes(source.rect, spot), {
        duration: duration * 1.2,
        easing: 'linear',
        fill: 'forwards',
      });
      await Promise.race([
        flight.finished,
        new Promise((resolve) => setTimeout(resolve, duration * 1.2 + 100)),
      ]);
    } finally {
      flyer.remove();
    }

    const layer = document.createElement('div');
    Object.assign(layer.style, fixedBox(spot));
    document.body.appendChild(layer);
    await Promise.allSettled(
      sparkles(layer, spot, 20, 2.2, 'ash').map((a) => a.finished),
    );
    layer.remove();
  } catch {
    // Decoration only.
  }
}

/** Where `element` is now, to fly from once its window has closed. */
export function castSource(
  element: Element | null | undefined,
): CastSource | null {
  if (!element) return null;
  const { x, y, width, height } = element.getBoundingClientRect();
  // Copied now: by the time the flight starts, the element may show another
  // card, such as On-deck's next one.
  return width && height
    ? {
        element: element.cloneNode(true) as Element,
        rect: { x, y, width, height },
      }
    : null;
}

/** A board card's root element, found by card ID. */
function cardRoot(cardId: string) {
  return document.querySelector<HTMLElement>(
    `[data-card-id="${CSS.escape(cardId)}"]`,
  );
}

/** A board card's image, found by card ID. */
export function cardImage(cardId: string) {
  return cardRoot(cardId)?.querySelector<HTMLElement>('.card-image') ?? null;
}

/** Where each card is on screen now, to animate from after a change. */
export function measureCards(cardIds: readonly string[]) {
  const rects = new Map<string, ScreenRect>();
  for (const id of cardIds) {
    const r = cardRoot(id)?.getBoundingClientRect();
    if (r?.width)
      rects.set(id, { x: r.x, y: r.y, width: r.width, height: r.height });
  }
  return rects;
}

/**
 * Slides one card from `from` to where it is now. A card that leads its
 * own stack moves the whole stack (its buttons too); one inside a stack
 * moves its card frame. The move uses the individual `translate` property
 * (positions use `transform`), and the twist and lift go on the card frame.
 */
function slide(cardId: string, from: ScreenRect): Animation[] {
  const root = cardRoot(cardId);
  const face = root?.querySelector<HTMLElement>('.card-image-wrapper');
  if (!root || !face) return [];
  const stackEl = root.closest<HTMLElement>('[data-stack-id]');
  const leads = !!stackEl && root.classList.contains('primary-card');
  const mover = leads ? stackEl! : face;

  const to = root.getBoundingClientRect();
  // `translate` is in board pixels, so undo the zoom.
  const zoom = root.offsetWidth ? to.width / root.offsetWidth : 1;
  const dx = (from.x - to.x) / zoom;
  const dy = (from.y - to.y) / zoom;
  if (Math.hypot(dx, dy) < 2) return [];
  const lean = dx <= 0 ? 1 : -1;
  // Longer moves take a little longer, so far ones don't look rushed.
  const duration = Math.min(560, 300 + Math.hypot(dx, dy) * zoom * 0.25);

  const moves = mover.animate(
    [
      { translate: `${dx}px ${dy}px` },
      {
        translate: `${dx * 0.85}px ${dy * 0.85 - 10}px`,
        offset: 0.2,
        easing: 'cubic-bezier(0.3, 0.6, 0.5, 1)',
      },
      {
        translate: `${-dx * 0.02}px ${-dy * 0.02}px`,
        offset: 0.8,
        easing: 'ease-out',
      },
      { translate: '0px 0px' },
    ],
    { duration, easing: 'linear' },
  );
  const twist = face.animate(
    [
      { rotate: '0deg', scale: '1' },
      { rotate: `${-6 * lean}deg`, scale: '1.06', offset: 0.2 },
      { rotate: `${3 * lean}deg`, scale: '0.98', offset: 0.8 },
      { rotate: '0deg', scale: '1' },
    ],
    { duration, easing: 'linear' },
  );
  // No z-index change: a stack that slides is new, so it's already on top,
  // and writing the inline style would clobber the one Vue binds.
  return [moves, twist];
}

function nudge(cardId: string, to: number): Animation[] {
  const face = cardRoot(cardId)?.querySelector<HTMLElement>(
    '.card-image-wrapper',
  );
  if (!face) return [];
  return [
    face.animate(
      [{ scale: '1' }, { scale: String(to), offset: 0.35 }, { scale: '1' }],
      { duration: 240, easing: 'ease-out' },
    ),
  ];
}

/**
 * The small flourish for cards moved between stacks (#124): attach, put
 * under, detach, take out, detach all. Each card slides from where it was
 * (measured with {@link measureCards} before the change) to its new place,
 * then sheds a little dust; the host card gives a small nudge, in when it
 * gains cards and out when it loses them. Never throws.
 */
export async function playMoveAnimation(
  from: ReadonlyMap<string, ScreenRect>,
  hostId: string | null,
  joining: boolean,
) {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function')
    return;
  try {
    await nextTick();
    await frame();
    const slides = [...from].flatMap(([id, rect]) => slide(id, rect));
    if (hostId && !joining) nudge(hostId, 1.03);
    await Promise.allSettled(slides.map((a) => a.finished));
    if (hostId && joining) nudge(hostId, 0.97);

    const dust = [...from.keys()].map(async (id) => {
      const image = cardImage(id);
      if (!image) return;
      const rect = image.getBoundingClientRect();
      const layer = document.createElement('div');
      Object.assign(layer.style, fixedBox(rect));
      document.body.appendChild(layer);
      await Promise.allSettled(
        sparkles(layer, rect, 10, 0.45).map((a) => a.finished),
      );
      layer.remove();
    });
    await Promise.allSettled(dust);
  } catch {
    // Decoration only.
  }
}

/** How long the other half takes to fly onto a melded card. */
const MELD_FLIGHT_MS = 480;

/**
 * Melding (#204): a copy of the other half (`partner`, measured before the
 * meld took it off the board) arcs onto the melded card and fades into it,
 * then the melded card pops with rings and sparkles. Without a partner only
 * the burst plays. Never throws: it's decoration.
 */
export async function playMeldAnimation(
  partner: CastSource | null,
  meldedId: string,
) {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function')
    return;
  try {
    await nextTick();
    await frame();
    const target = cardRoot(meldedId)?.querySelector<HTMLElement>(
      '.card-image-wrapper',
    );
    const image = cardImage(meldedId);
    if (!target || !image) return;

    if (partner) {
      const r = image.getBoundingClientRect();
      const flyer = makeFlyer(partner.element, partner.rect);
      try {
        const options = {
          duration: MELD_FLIGHT_MS,
          easing: 'cubic-bezier(0.45, 0, 0.3, 1)',
          fill: 'forwards' as const,
        };
        const flight = flyer.animate(
          flightKeyframes('arc', partner.rect, {
            x: r.x,
            y: r.y,
            width: r.width,
            height: r.height,
          }),
          options,
        );
        // Fades into the melded card over the last stretch.
        flyer.animate(
          [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }],
          options,
        );
        // Capped, in case animations pause in a hidden tab.
        await Promise.race([
          flight.finished,
          new Promise((resolve) => setTimeout(resolve, MELD_FLIGHT_MS + 100)),
        ]);
      } finally {
        flyer.remove();
      }
    }
    await land(target, 'sparkleRing');
  } catch {
    // Decoration only.
  }
}

/**
 * Plays a removed card out (#124): it shrinks, tips and fades, leaving a
 * puff of dust. A card that leads its stack takes the stack's buttons with
 * it. Resolves once it's gone from view, so the card can be removed then.
 * Never throws.
 */
export async function playRemoveAnimation(cardId: string) {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function')
    return;
  try {
    const root = cardRoot(cardId);
    const face = root?.querySelector<HTMLElement>('.card-image-wrapper');
    if (!root || !face) return;
    const stackEl = root.closest<HTMLElement>('[data-stack-id]');
    const leads = !!stackEl && root.classList.contains('primary-card');

    const rect = (cardImage(cardId) ?? face).getBoundingClientRect();
    const layer = document.createElement('div');
    Object.assign(layer.style, fixedBox(rect));
    document.body.appendChild(layer);
    const dust = sparkles(layer, rect, 18, 0.6);
    void Promise.allSettled(dust.map((a) => a.finished)).then(() =>
      layer.remove(),
    );

    const out = {
      duration: 260,
      easing: 'cubic-bezier(0.5, 0, 0.75, 0)',
      fill: 'forwards' as const,
    };
    const animations = [
      face.animate(
        [
          { rotate: '0deg', scale: '1', opacity: 1 },
          { rotate: '-8deg', scale: '0.55', opacity: 0 },
        ],
        out,
      ),
    ];
    const buttons = leads
      ? stackEl!.querySelector<HTMLElement>(
          '.primary-card-wrapper > .stack-actions',
        )
      : null;
    if (buttons && buttons !== root)
      animations.push(buttons.animate([{ opacity: 1 }, { opacity: 0 }], out));
    // Capped, so the card is removed even if the animation stalls (say,
    // in a hidden tab, where animations pause).
    await Promise.race([
      Promise.allSettled(animations.map((a) => a.finished)),
      new Promise((resolve) => setTimeout(resolve, out.duration + 100)),
    ]);
  } catch {
    // Decoration only.
  }
}

/**
 * Flips a card face up (On-deck's reveal): `back` turns away until it's
 * edge-on, then `face` turns in from edge-on. Resolves once done, at once
 * with reduced motion. `face` stays edge-on until its turn starts.
 */
export async function playRevealAnimation(
  face: HTMLElement,
  back: HTMLElement,
  duration: number,
) {
  if (reducedMotion() || typeof Element.prototype.animate !== 'function')
    return;
  const half = duration / 2;
  const away = back.animate(revealKeyframes(0, 90), {
    duration: half,
    easing: 'ease-in',
    fill: 'forwards',
  });
  const into = face.animate(revealKeyframes(-90, 0), {
    duration: half,
    delay: half,
    easing: 'ease-out',
    fill: 'backwards',
  });
  try {
    await Promise.race([
      Promise.all([away.finished, into.finished]),
      new Promise((resolve) => setTimeout(resolve, duration + 100)),
    ]);
  } catch {
    // Canceled: the card changed or the panel closed mid-flip.
  } finally {
    into.cancel();
  }
}
