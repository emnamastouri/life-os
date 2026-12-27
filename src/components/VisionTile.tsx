import type { VisionRow } from '@/data/schema';
import { tr } from '@/lib/i18n';
import { cx, Studs } from './ui';

/** One vision of the board: the image with its words, or the words alone on a coloured ground. */
export function VisionTile({ vision, className }: { vision: VisionRow; className?: string }) {
  const { words, why, image, look } = vision;
  if (image) {
    return (
      <span className={cx('relative block overflow-hidden rounded-card bg-sunken', className)}>
        <img
          src={image}
          alt={words ? '' : tr('Image sans mots', 'Image without words')}
          decoding="async"
          className="block max-h-[460px] min-h-24 w-full object-cover"
        />
        {words && (
          <span className="scrim absolute inset-x-0 bottom-0 px-3.5 pt-14 pb-3 text-white">
            <span dir="auto" className="wide block text-lg leading-tight font-bold text-balance wrap-anywhere">
              {words}
            </span>
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      data-look={look}
      className={cx('look relative flex min-h-40 flex-col justify-end overflow-hidden rounded-card p-4', className)}
    >
      <Studs className="absolute -end-10 -top-8 h-64 opacity-15 [--ink:#fff]" />
      <span
        dir="auto"
        className={cx(
          'wide relative block leading-[1.08] font-bold text-balance wrap-anywhere',
          words.length <= 24 ? 'text-3xl' : words.length <= 70 ? 'text-2xl' : 'text-lg',
        )}
      >
        {words}
      </span>
      {why && (
        <span dir="auto" className="relative mt-2 line-clamp-3 text-sm font-medium">
          {why}
        </span>
      )}
    </span>
  );
}
