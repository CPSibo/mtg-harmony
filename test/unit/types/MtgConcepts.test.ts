import { describe, expect, it } from 'vitest';
import { isCounter } from '~/types/MtgConcepts';

describe('isCounter (#222)', () => {
  it.each([
    ['plus-one', true],
    ['loyalty', true],
    ['defense', true], // No ms-counter- symbol, but a counter (#272).
    ['prepared', false],
    ['flying', false],
  ] as const)('%s → %s', (key, expected) => {
    expect(isCounter(key)).toBe(expected);
  });
});
