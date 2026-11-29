import { describe, expect, it } from 'vitest';
import { cardsLabel } from '~/composables/useActionToast';
import { makeCard } from '../fixtures/cards';

describe('cardsLabel (#237)', () => {
  it('names one card and counts more', () => {
    const a = makeCard({ name: 'Grizzly Bears' });
    const b = makeCard({ name: 'Llanowar Elves' });
    expect(cardsLabel([a])).toBe('Grizzly Bears');
    expect(cardsLabel([a, b])).toBe('2 cards');
  });
});
