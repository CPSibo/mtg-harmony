/** The sizes in public/favicon.ico: browser tabs, high-DPI tabs, shortcuts. */
export const FAVICON_SIZES = [16, 32, 48];

/**
 * Packs PNG images into one ICO file. Every current browser reads PNG data
 * inside an ICO, so there's no need for the old bitmap format.
 * @param {{ size: number, png: Buffer }[]} images Square images, smallest first.
 * @returns {Buffer}
 */
export function packIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // Reserved.
  header.writeUInt16LE(1, 2); // Type: icon.
  header.writeUInt16LE(images.length, 4);

  let offset = header.length + images.length * 16;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size; // Width; 0 means 256.
    entry[1] = size >= 256 ? 0 : size; // Height.
    entry[2] = 0; // No palette.
    entry[3] = 0; // Reserved.
    entry.writeUInt16LE(1, 4); // Colour planes.
    entry.writeUInt16LE(32, 6); // Bits per pixel.
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });

  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}
