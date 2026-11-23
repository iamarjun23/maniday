// Photos are shrunk in the browser before upload, so a 12 MB phone photo becomes a ~300 KB WebP.
// The site build makes the final sizes; this only caps what is stored.
const MAX_EDGE = 2000;

export async function prepareImage(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error('That file is not an image.');
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale);
  if (width < 400) throw new Error('That photo is too small (at least 400 pixels wide, please).');
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/webp', 0.82));
  if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot convert photos. Please use Chrome, Edge, Firefox or Safari 17+.');
  return { blob, width, height };
}
