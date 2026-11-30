import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAVICON_SIZES, packIco } from '../../../scripts/icons/ico.mjs';

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** A minimal PNG-looking buffer: the signature, then `size` as a marker. */
function fakePng(size: number): Buffer {
  return Buffer.from([...PNG_SIGNATURE, size]);
}

/** The images an ICO file holds: width, height and PNG data. */
function readIco(file: Buffer) {
  expect(file.readUInt16LE(0), 'reserved').toBe(0);
  expect(file.readUInt16LE(2), 'type: icon').toBe(1);
  const count = file.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => {
    const entry = 6 + i * 16;
    const length = file.readUInt32LE(entry + 8);
    const offset = file.readUInt32LE(entry + 12);
    return {
      width: file[entry] || 256,
      height: file[entry + 1] || 256,
      data: file.subarray(offset, offset + length),
    };
  });
}

describe('packIco', () => {
  it('packs PNG images into an ICO with a directory entry each', () => {
    const ico = packIco([
      { size: 16, png: fakePng(16) },
      { size: 32, png: fakePng(32) },
    ]);
    const images = readIco(ico);
    expect(images.map((i) => [i.width, i.height])).toEqual([
      [16, 16],
      [32, 32],
    ]);
    expect([...images[1]!.data]).toEqual([...fakePng(32)]);
  });

  it('writes 256 px as 0 in the directory, as the format requires', () => {
    const ico = packIco([{ size: 256, png: fakePng(0) }]);
    expect(ico[6]).toBe(0);
    expect(ico[7]).toBe(0);
  });
});

// #330: public/favicon.ico was the Nuxt scaffold's icon, a single 32 px
// bitmap. It's rendered from scripts/icons/icon.html now (`npm run icons`).
describe('public/favicon.ico', () => {
  it('is the rendered Harmony icon, as PNGs at every favicon size', () => {
    const images = readIco(readFileSync('public/favicon.ico'));
    expect(images.map((i) => i.width)).toEqual(FAVICON_SIZES);
    for (const image of images) {
      expect([...image.data.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    }
  });
});
