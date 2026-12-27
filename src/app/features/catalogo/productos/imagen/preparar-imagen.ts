import { PRODUCT_IMAGE_RULES as RULES } from '@core/constants';

export type ImageProblemCode = 'BAD_TYPE' | 'TOO_BIG' | 'SOURCE_TOO_BIG' | 'DAMAGED';

export class ImageProblem extends Error {
  constructor(readonly code: ImageProblemCode) { super(code); }
}

export interface PreparedImage {
  blob: Blob;
  name: string;
}

export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!(RULES.TYPES as readonly string[]).includes(file.type)) throw new ImageProblem('BAD_TYPE');
  if (file.size > RULES.MAX_SOURCE_BYTES) throw new ImageProblem('SOURCE_TOO_BIG');
  const bitmap = await createImageBitmap(file).catch(() => { throw new ImageProblem('DAMAGED'); });
  try {
    const target = fitWithin(bitmap.width, bitmap.height, RULES.MAX_SIDE);
    if (target.width === bitmap.width && target.height === bitmap.height && file.size <= RULES.MAX_BYTES) {
      return { blob: file, name: file.name };
    }
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, target.width, target.height);
    const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, file.type, RULES.JPEG_QUALITY));
    if (!blob) throw new ImageProblem('DAMAGED');
    if (blob.size > RULES.MAX_BYTES) throw new ImageProblem('TOO_BIG');
    return { blob, name: file.name };
  } finally {
    bitmap.close();
  }
}
