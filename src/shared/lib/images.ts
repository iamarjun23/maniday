// Content stores image paths as plain strings:
//   "projects/residence-mudigere.jpg"   a file committed under src/assets/images/
//   "https://firebasestorage..."        an image uploaded in the admin (width and height saved alongside)
// Both go through astro:assets, so every image is resized, converted to WebP and served from our own domain.
import type { ImageMetadata } from 'astro';
import type { Photo } from './types';

const local = import.meta.glob<{ default: ImageMetadata }>('../../assets/images/**/*.{jpg,jpeg,png,webp,avif}', { eager: true });

export type ImageSource = ImageMetadata | string;

export function resolveImage(src: string): ImageSource {
  if (/^https?:\/\//.test(src)) return src;
  const hit = local[`../../assets/images/${src}`];
  if (!hit) throw new Error(`Image not found: src/assets/images/${src} (referenced from content)`);
  return hit.default;
}

/** Props for <Image>/<Picture>: local files carry their own size; remote ones use the saved size. */
export function imageProps(photo: Photo) {
  const src = resolveImage(photo.src);
  return typeof src === 'string'
    ? { src, width: photo.width ?? 1600, height: photo.height ?? 1067 }
    : { src };
}
