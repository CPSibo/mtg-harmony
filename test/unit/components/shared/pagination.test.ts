import { describe, expect, it } from 'vitest';
import { pageRange } from '~/components/shared/pagination';

describe('pageRange (#309)', () => {
  it('lists every page when there are few', () => {
    expect(pageRange(1, 3)).toEqual([1, 2, 3]);
    expect(pageRange(3, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps the window at the start for the first pages', () => {
    expect(pageRange(1, 20)).toEqual([1, 2, 3, 4, 5]);
    expect(pageRange(3, 20)).toEqual([1, 2, 3, 4, 5]);
  });

  it('centers the window on the page in the middle', () => {
    expect(pageRange(10, 20)).toEqual([8, 9, 10, 11, 12]);
  });

  it('keeps the window at the end for the last pages', () => {
    expect(pageRange(19, 20)).toEqual([16, 17, 18, 19, 20]);
    expect(pageRange(20, 20)).toEqual([16, 17, 18, 19, 20]);
  });

  it('takes the number of siblings', () => {
    expect(pageRange(5, 10, 1)).toEqual([4, 5, 6]);
  });
});
