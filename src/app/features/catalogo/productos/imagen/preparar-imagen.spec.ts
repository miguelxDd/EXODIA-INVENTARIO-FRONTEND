import { fitWithin, ImageProblem, prepareImage } from './preparar-imagen';
import { imageFile } from './imagen.testing';

describe('prepareImage', () => {
  const problem = async (file: File) => prepareImage(file).then(
    () => null, (error: unknown) => (error as ImageProblem).code);

  it('should fit the longest side within the limit keeping the ratio', () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
  });

  it('should keep a small image untouched', async () => {
    const file = await imageFile(100, 50);
    expect((await prepareImage(file)).blob).toBe(file);
  });

  it('should reduce a large image before uploading', async () => {
    const result = await prepareImage(await imageFile(3000, 1500, 'image/jpeg'));
    const bitmap = await createImageBitmap(result.blob);

    expect([bitmap.width, bitmap.height]).toEqual([2048, 1024]);
    expect(result.blob.type).toBe('image/jpeg');
  }, 20000);

  it('should reject other types, huge files and damaged images', async () => {
    expect(await problem(new File(['a'], 'a.gif', { type: 'image/gif' }))).toBe('BAD_TYPE');
    expect(await problem(new File([new Uint8Array(26 * 1024 * 1024)], 'a.png', { type: 'image/png' }))).toBe('SOURCE_TOO_BIG');
    expect(await problem(new File(['not an image'], 'a.png', { type: 'image/png' }))).toBe('DAMAGED');
  });
});
