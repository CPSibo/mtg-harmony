import { describe, expect, it } from 'vitest';
import { kbdLabel } from '~/utils/kbd';

describe('kbdLabel (#309)', () => {
  it('shows letters and unknown keys as they are', () => {
    expect(kbdLabel('a', false)).toBe('a');
    expect(kbdLabel('space', false)).toBe('space');
    expect(kbdLabel('/', true)).toBe('/');
  });

  it('draws named keys as symbols', () => {
    expect(kbdLabel('shift', false)).toBe('⇧');
    expect(kbdLabel('enter', false)).toBe('↵');
    expect(kbdLabel('escape', false)).toBe('Esc');
    expect(kbdLabel('arrowup', false)).toBe('↑');
  });

  it('names the modifiers for the platform', () => {
    expect(kbdLabel('meta', false)).toBe('Ctrl');
    expect(kbdLabel('meta', true)).toBe('⌘');
    expect(kbdLabel('ctrl', true)).toBe('⌃');
    expect(kbdLabel('alt', false)).toBe('Alt');
    expect(kbdLabel('alt', true)).toBe('⌥');
  });
});
