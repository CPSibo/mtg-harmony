/**
 * `uri` as a CSS `url("…")` value, escaped so a quote, backslash or newline
 * in it can't end the string. Card image URLs come from Scryfall and from
 * saved storage; unescaped, a `'` in one breaks the image (#292). Vue sets
 * inline styles one property at a time, so this was never a way out into
 * other CSS, and the CSP's `img-src` limits which hosts an image can load from.
 */
export function cssUrl(uri: string): string {
  const escaped = uri.replace(/["\\\n\r\f]/g, (c) =>
    c === '"' || c === '\\' ? `\\${c}` : `\\${c.charCodeAt(0).toString(16)} `,
  );
  return `url("${escaped}")`;
}
