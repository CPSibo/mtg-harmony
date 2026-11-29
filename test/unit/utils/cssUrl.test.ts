import { describe, expect, it } from 'vitest';
import { cssUrl } from '~/utils/cssUrl';

// #292: a quote or backslash in a card image URL mustn't end the CSS string.
describe('cssUrl', () => {
  it('quotes a plain URL', () => {
    expect(cssUrl('https://cards.scryfall.io/normal/a.jpg')).toBe(
      'url("https://cards.scryfall.io/normal/a.jpg")',
    );
  });

  it.each([
    ["it's.jpg", 'url("it\'s.jpg")'],
    ['a"b.jpg', 'url("a\\"b.jpg")'],
    ['a\\b.jpg', 'url("a\\\\b.jpg")'],
    ['a)b.jpg', 'url("a)b.jpg")'],
  ])('escapes %s', (uri, css) => {
    expect(cssUrl(uri)).toBe(css);
  });

  it('keeps a newline from ending the string', () => {
    expect(cssUrl('a\nb')).toBe('url("a\\a b")');
  });
});
