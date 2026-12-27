export async function imageFile(width: number, height: number, type = 'image/png'): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d')!.fillRect(0, 0, width, height);
  const blob = await new Promise<Blob>(done => canvas.toBlob(b => done(b!), type));
  return new File([blob], 'foto', { type });
}
