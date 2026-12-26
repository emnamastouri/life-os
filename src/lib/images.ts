import { tr } from './i18n';

/** Longest side, in pixels: sharp on a phone and on most computers. */
const SIDE = 1600;
/** What an image may weigh. About 40 of them then fit in 8 MB. */
const TARGET = 160_000;

async function open(file: Blob): Promise<HTMLImageElement> {
  const image = new Image();
  const address = URL.createObjectURL(file);
  image.src = address;
  try {
    await image.decode();
    return image;
  } catch {
    throw new Error(
      tr(
        "Cette image ne s'ouvre pas ici. Essaie avec une photo JPG ou PNG, ou une capture d'écran.",
        'This image cannot be opened here. Try a JPG or PNG photo, or a screenshot.',
      ),
    );
  } finally {
    URL.revokeObjectURL(address);
  }
}

function draw(image: HTMLImageElement, side: number): HTMLCanvasElement {
  // An SVG may have no size of its own.
  const width = image.naturalWidth || side;
  const height = image.naturalHeight || side;
  const scale = Math.min(1, side / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const brush = canvas.getContext('2d')!;
  // Transparent images are laid on white.
  brush.fillStyle = '#fff';
  brush.fillRect(0, 0, canvas.width, canvas.height);
  brush.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

const toText = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('FileReader'));
    reader.readAsDataURL(blob);
  });

/**
 * A photo from the phone weighs several megabytes. It is drawn again, smaller, on this device: the original never
 * leaves it, and neither does what it hides (place, date, camera).
 */
export async function shrinkImage(file: Blob): Promise<string> {
  const image = await open(file);
  let best: Blob | null = null;
  for (const side of [SIDE, 1280, 1000, 760]) {
    const canvas = draw(image, side);
    for (const quality of [0.82, 0.7, 0.58]) {
      let blob = await encode(canvas, 'image/webp', quality);
      // Safari does not write WebP and answers with a heavy PNG.
      if (blob?.type !== 'image/webp') blob = await encode(canvas, 'image/jpeg', quality);
      if (blob && (!best || blob.size < best.size)) best = blob;
      if (best && best.size <= TARGET) return toText(best);
    }
  }
  if (!best) throw new Error(tr("Cette image n'a pas pu être réduite.", 'This image could not be reduced.'));
  return toText(best);
}

export const isImage = (file: File): boolean => file.type.startsWith('image/') || /\.(heic|heif)$/i.test(file.name);
