import { describe, expect, it } from 'vitest';
import { gestureBetween } from '~/features/tour/gestures';

const view = (x: number, y: number, scale: number) => ({ x, y, scale });

describe('telling a pan from a zoom (#110)', () => {
  it('is nothing when the view stays put', () => {
    expect(gestureBetween(view(0, 0, 1), view(0, 0, 1))).toBeNull();
  });

  it('is a zoom when the scale changes, even though the view moves too', () => {
    expect(gestureBetween(view(0, 0, 1), view(-40, -30, 1.2))).toBe('zoom');
  });

  it('is a pan when only the position changes', () => {
    expect(gestureBetween(view(0, 0, 1), view(25, 0, 1))).toBe('pan');
  });

  it('ignores sub-pixel drift', () => {
    expect(gestureBetween(view(0, 0, 1), view(0.3, 0.2, 1))).toBeNull();
  });
});
