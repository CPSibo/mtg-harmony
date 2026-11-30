/** The sizes in public/favicon.ico. */
export const FAVICON_SIZES: number[];

/** Packs square PNG images, smallest first, into one ICO file. */
export function packIco(images: { size: number; png: Buffer }[]): Buffer;
