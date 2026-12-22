import { useWindowSize } from '@vueuse/core';
import { computed, onScopeDispose, ref, toValue, watch } from 'vue';
import type { MaybeRefOrGetter } from 'vue';
import type { ElementSize, Position } from '@vueuse/core';

/** A board-pixel rectangle. */
interface Rect extends Position, ElementSize {}
import { createFollower } from './pointerSmoothing';

interface PanAndZoomSettings {
  size: ElementSize;
  onEnd?: (position: Position) => void;
  disabled?: MaybeRefOrGetter<boolean>;
  /** Pan easing in ms; 0 is off (#104). */
  smoothing?: MaybeRefOrGetter<number>;
}

export function usePanAndZoom(settings: PanAndZoomSettings) {
  const isEnabled = computed(() => {
    return !(toValue(settings.disabled) ?? false);
  });

  // Fixed for the board's life, so not reactive.
  const size: ElementSize = settings?.size ?? { width: 5000, height: 5000 };

  const { width: windowWidth, height: windowHeight } = useWindowSize();

  const DEFAULT_SCALE = 1.5;
  const scale = ref(DEFAULT_SCALE);
  const position = ref<Position>(centeredOn(size.width / 2, size.height / 2));
  // The board point mid-screen. Read when a gesture ends, not reacted to, so
  // a function (#105).
  const center = (): Position => ({
    x: (windowWidth.value / 2 - position.value.x) / scale.value,
    y: (windowHeight.value / 2 - position.value.y) / scale.value,
  });

  const smoothing = () => toValue(settings.smoothing) ?? 0;
  // Pans go through this, so they can ease (#104). Zoom is immediate.
  const panFollower = createFollower((p) => {
    position.value = clampPosition(p.x, p.y);
  }, smoothing);

  const scrollSpeed = 0.1;
  const pinchSpeed = 0.01;

  // Shown by the board (its cursor), so reactive.
  const isDragging = ref(false);
  // Only the handlers read the rest of the gesture state, so it isn't.
  let dragStart: Position = { x: 0, y: 0 };
  let positionAtDragStart: Position = { x: 0, y: 0 };

  // Touch state for pinch and single-finger pan
  // Touch points currently on the screen, by Touch.identifier. Not reactive:
  // only the touch handlers read it.
  const activeTouches = new Map<number, Position>();
  let pinchStartDistance: number | null = null;
  let scaleAtPinchStart = 1.0;

  const style = computed(() => {
    const width = `width:${size.width}px`;
    const height = `height:${size.height}px`;
    const transform = `transform:translate(${position.value.x}px, ${position.value.y}px) scale(${scale.value})`;

    return [width, height, transform].reduce(
      (total, current) => `${total}${current};`,
      '',
    );
  });

  // ─── Wheel (scroll-to-zoom + pinch-to-zoom) ──────────────────────────────

  function onWheel(e: WheelEvent) {
    stopGlide();
    if (!isEnabled.value) return;

    e.preventDefault();
    panFollower.finish();

    let delta = e.deltaY;
    let factor: number;

    const isPinch = e.ctrlKey && e.deltaMode === 0 && !Number.isInteger(delta);

    if (isPinch) {
      factor = 1 - delta * pinchSpeed;
    } else {
      if (e.deltaMode === 0) delta /= 100;
      if (e.deltaMode === 1) delta /= 3;
      factor = 1 - delta * scrollSpeed;
    }

    // Cursor position relative to the canvas origin (top-left corner)
    const originX = position.value.x;
    const originY = position.value.y;
    const cursorX = e.clientX - originX;
    const cursorY = e.clientY - originY;

    const requestedScale = scale.value * factor;

    const previousScale = scale.value;
    scale.value = clampScale(requestedScale);

    const appliedFactor = scale.value / previousScale;

    if (scale.value !== previousScale) {
      // Shift position so the point under the cursor stays fixed
      const requestedX = position.value.x - cursorX * (appliedFactor - 1);
      const requestedY = position.value.y - cursorY * (appliedFactor - 1);

      position.value = clampPosition(requestedX, requestedY);
    }

    // A pan under way goes on from here, not from where it started (#341).
    if (isDragging.value) startPan({ x: e.clientX, y: e.clientY });

    if (settings.onEnd) settings.onEnd(position.value);
  }

  /** Starts a pan, or restarts it, with the pointer at `pointer`. */
  function startPan(pointer: Position) {
    isDragging.value = true;
    dragStart = { ...pointer };
    positionAtDragStart = { ...position.value };
    panFollower.jump(positionAtDragStart);
  }

  // ─── Mouse pan ───────────────────────────────────────────────────────────

  function onMouseDown(e: MouseEvent) {
    stopGlide();
    if (!isEnabled.value) return;

    e.preventDefault();
    startPan({ x: e.clientX, y: e.clientY });
  }

  function onMouseMove(e: MouseEvent) {
    if (!isEnabled.value) return;

    if (!isDragging.value) return;

    const pointer = { x: e.clientX, y: e.clientY };
    panFollower.to({
      x: positionAtDragStart.x + (pointer.x - dragStart.x),
      y: positionAtDragStart.y + (pointer.y - dragStart.y),
    });
  }

  function clampPosition(requestedX: number, requestedY: number) {
    const minAllowableX = -size.width * scale.value + windowWidth.value;
    const maxAllowableX = 0;

    const minAllowableY = -size.height * scale.value + windowHeight.value;
    const maxAllowableY = 0;

    const finalX = Math.min(Math.max(requestedX, minAllowableX), maxAllowableX);
    const finalY = Math.min(Math.max(requestedY, minAllowableY), maxAllowableY);

    return {
      x: finalX,
      y: finalY,
    };
  }

  function clampScale(requestedScale: number) {
    const minAllowableScale = Math.max(
      windowWidth.value / size.width,
      windowHeight.value / size.height,
    );
    const maxAllowableScale = 3;

    return Math.min(
      Math.max(requestedScale, minAllowableScale),
      maxAllowableScale,
    );
  }

  /** The position that puts board point (x, y) mid-screen at this scale. */
  function centeredOn(x: number, y: number): Position {
    return {
      x: windowWidth.value / 2 - x * scale.value,
      y: windowHeight.value / 2 - y * scale.value,
    };
  }

  /** Jumps to a view, as one finished move (#218). */
  function jumpTo(nextScale: number, x: number, y: number) {
    panFollower.finish();
    scale.value = clampScale(nextScale);
    const p = centeredOn(x, y);
    position.value = clampPosition(p.x, p.y);
    panFollower.jump(position.value);
    if (settings.onEnd) settings.onEnd(position.value);
  }

  /**
   * Shows all of a board rect, centered, with a margin. Zooms out as far as
   * it needs but never in past the default scale, so one card isn't huge.
   */
  function fitRect(rect: Rect, margin = 48) {
    const fit = Math.min(
      (windowWidth.value - margin * 2) / rect.width,
      (windowHeight.value - margin * 2) / rect.height,
    );
    jumpTo(
      Math.min(fit, DEFAULT_SCALE),
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
  }

  /** The frame of a glide under way, so a new gesture can stop it. */
  let glideFrame: number | undefined;

  function stopGlide() {
    if (glideFrame !== undefined) cancelAnimationFrame(glideFrame);
    glideFrame = undefined;
  }

  /**
   * Slides to a view (a position and scale) over `ms`, easing out, as one
   * finished move (#110): the tour puts the view back this way, so it isn't
   * disorienting. With no duration, as under reduced motion, it jumps.
   */
  function glideTo(view: Position & { scale: number }, ms: number) {
    stopGlide();
    panFollower.finish();
    const from = { ...position.value, scale: scale.value };
    const end = () => {
      scale.value = clampScale(view.scale);
      position.value = clampPosition(view.x, view.y);
      panFollower.jump(position.value);
      glideFrame = undefined;
      if (settings.onEnd) settings.onEnd(position.value);
    };
    if (ms <= 0) return end();
    const start = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      if (t >= 1) return end();
      const k = 1 - (1 - t) ** 3;
      scale.value = from.scale + (view.scale - from.scale) * k;
      position.value = {
        x: from.x + (view.x - from.x) * k,
        y: from.y + (view.y - from.y) * k,
      };
      glideFrame = requestAnimationFrame(frame);
    };
    glideFrame = requestAnimationFrame(frame);
  }
  onScopeDispose(stopGlide);

  /** Back to the starting view: the middle of the board, default scale. */
  function resetView() {
    jumpTo(DEFAULT_SCALE, size.width / 2, size.height / 2);
  }

  /** Pans by an offset in screen pixels, as one finished move. */
  function panBy(dx: number, dy: number) {
    panFollower.finish();
    position.value = clampPosition(
      position.value.x + dx,
      position.value.y + dy,
    );
    if (settings.onEnd) settings.onEnd(position.value);
  }

  function endPan() {
    panFollower.finish();
    isDragging.value = false;
  }

  /**
   * Puts board point (x, y) mid-screen, zoomed in to at least `minScale`, as
   * one finished move (#219).
   */
  function centerOn(x: number, y: number, minScale = 1) {
    panFollower.finish();
    scale.value = clampScale(Math.max(scale.value, minScale));
    position.value = clampPosition(
      windowWidth.value / 2 - x * scale.value,
      windowHeight.value / 2 - y * scale.value,
    );
    panFollower.jump(position.value);
    if (settings.onEnd) settings.onEnd(position.value);
  }

  function onMouseUp(_e: MouseEvent) {
    if (!isEnabled.value) return;

    endPan();
  }

  function onMouseLeave(_e: MouseEvent) {
    if (!isEnabled.value) return;

    endPan();
  }

  // ─── Touch pan + pinch-to-zoom ───────────────────────────────────────────

  function getTouchDistance(a: Position, b: Position): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  function getTouchMidpoint(a: Position, b: Position): Position {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function onTouchStart(e: TouchEvent) {
    stopGlide();
    if (!isEnabled.value) return;

    e.preventDefault();

    for (const touch of e.changedTouches) {
      activeTouches.set(touch.identifier, {
        x: touch.clientX,
        y: touch.clientY,
      });
    }

    const touchList = [...activeTouches.values()];

    if (touchList.length === 1) {
      // Single finger: begin pan
      startPan(touchList[0]!);
    } else if (touchList.length === 2) {
      // Two fingers: begin pinch, cancel pan
      panFollower.finish();
      isDragging.value = false;
      pinchStartDistance = getTouchDistance(touchList[0]!, touchList[1]!);
      scaleAtPinchStart = scale.value;
    }
  }

  function onTouchMove(e: TouchEvent) {
    if (!isEnabled.value) return;

    e.preventDefault();

    for (const touch of e.changedTouches) {
      activeTouches.set(touch.identifier, {
        x: touch.clientX,
        y: touch.clientY,
      });
    }

    const touchList = [...activeTouches.values()];

    if (touchList.length === 1 && isDragging.value) {
      // Pan
      panFollower.to({
        x: positionAtDragStart.x + (touchList[0]!.x - dragStart.x),
        y: positionAtDragStart.y + (touchList[0]!.y - dragStart.y),
      });
    } else if (touchList.length === 2 && pinchStartDistance !== null) {
      const currentDistance = getTouchDistance(touchList[0]!, touchList[1]!);
      const factor =
        (scaleAtPinchStart * (currentDistance / pinchStartDistance)) /
        scale.value;

      const midpoint = getTouchMidpoint(touchList[0]!, touchList[1]!);

      const midX = midpoint.x - position.value.x;
      const midY = midpoint.y - position.value.y;

      const requestedScale = scale.value * factor;

      const previousScale = scale.value;
      scale.value = clampScale(requestedScale);

      const appliedFactor = scale.value / previousScale;

      if (scale.value !== previousScale) {
        // Shift canvas so the pinch midpoint stays fixed on screen.
        const requestedX = position.value.x - midX * (appliedFactor - 1);
        const requestedY = position.value.y - midY * (appliedFactor - 1);

        position.value = clampPosition(requestedX, requestedY);
      }
    }
  }

  // Not canceled: the board listens passively so taps still become clicks.
  // Also takes touchcancel, so a touch the browser drops isn't left behind
  // to turn the next one-finger pan into a pinch.
  function onTouchEnd(e: TouchEvent) {
    for (const touch of e.changedTouches) {
      activeTouches.delete(touch.identifier);
    }

    const touchList = [...activeTouches.values()];

    if (touchList.length < 2) {
      pinchStartDistance = null;
    }

    if (touchList.length === 0) {
      endPan();
    } else if (touchList.length === 1) {
      // Finger lifted during pinch → resume pan with remaining finger
      startPan(touchList[0]!);
    }
  }

  // A window that grows, or a phone turned, may show past the board's edge or
  // need more zoom to be filled (#341).
  watch([windowWidth, windowHeight], () => {
    stopGlide();
    panFollower.finish();
    scale.value = clampScale(scale.value);
    position.value = clampPosition(position.value.x, position.value.y);
    if (settings.onEnd) settings.onEnd(position.value);
  });

  watch(isDragging, (value) => {
    if (value) return;

    if (settings.onEnd) settings.onEnd(position.value);
  });

  return {
    isEnabled,
    size,
    position,
    center,
    scale,
    style,
    isDragging,
    panBy,
    centerOn,
    fitRect,
    resetView,
    glideTo,
    onWheel,
    onMouseDown,
    onMouseMove,
    onMouseUp,
    onMouseLeave,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onTouchCancel: onTouchEnd,
  };
}
