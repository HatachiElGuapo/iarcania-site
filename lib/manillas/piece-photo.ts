// Foto de una pieza terminada. (photo.ts es otra cosa: lee dibujos del cuaderno.)

export const MAX_PHOTO_BYTES = 900_000;
export const MAX_PHOTO_SIDE = 1400;

export const photoPath = (designId: string, version: number) => `/manillas/foto/${designId}?v=${version}`;

export const isJpeg = (b: Uint8Array) => b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** Tamaño final, sin agrandar ni deformar. */
export function fitPhoto(width: number, height: number): { width: number; height: number } {
  const k = Math.min(1, MAX_PHOTO_SIDE / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}
