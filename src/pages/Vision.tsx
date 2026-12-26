import { ImagePlus, Images, MonitorPlay, Star, Type } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { isDialogOpen, openDialog } from '@/components/dialogs';
import { toast } from '@/components/toast';
import { Button, cx, Empty, PageHeader, Panel } from '@/components/ui';
import { VisionTile } from '@/components/VisionTile';
import { saveSettings } from '@/data/actions';
import { useSettings, useTable } from '@/data/hooks';
import type { VisionRow } from '@/data/schema';
import { store } from '@/data/store';
import { fullDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { isImage, shrinkImage } from '@/lib/images';
import { startScreensaver } from '@/lib/screensaver';
import { count } from '@/lib/text';
import { MAX_IMAGES, sortVisions } from '@/lib/visions';

const DELAYS = [1, 3, 5, 10];

export function Vision() {
  const visions = useTable('visions');
  const { screensaver } = useSettings();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [isOver, setOver] = useState(false);
  const open = sortVisions(visions.filter((vision) => !vision.done_on));
  const done = visions
    .filter((vision) => vision.done_on)
    .sort((a, b) => b.done_on!.localeCompare(a.done_on!) || b.updated_at.localeCompare(a.updated_at));

  const addFiles = useCallback(async (files: File[]): Promise<void> => {
    const images = files.filter(isImage);
    if (images.length === 0) return;
    const room = MAX_IMAGES - store.list('visions').filter((vision) => vision.image).length;
    const added: VisionRow[] = [];
    let problem = '';
    setBusy(images.length);
    for (const image of images.slice(0, Math.max(0, room))) {
      try {
        added.push(store.create('visions', { image: await shrinkImage(image) }));
      } catch (error) {
        problem = (error as Error).message;
      }
      setBusy((left) => left - 1);
    }
    setBusy(0);
    if (images.length > room) {
      problem = tr(
        `Le tableau garde ${MAX_IMAGES} images au plus. Supprimes-en pour en ajouter d'autres.`,
        `The board holds ${MAX_IMAGES} images at most. Delete some to add others.`,
      );
    }
    if (problem) return toast(problem);
    // One image: its words come right after. Several: they are all on the board already.
    if (added.length === 1) openDialog({ kind: 'vision', row: added[0] });
    else if (added.length > 1) {
      toast(tr(`${added.length} images ajoutées`, `${added.length} images added`), () =>
        store.removeMany(
          'visions',
          added.map((vision) => vision.id),
        ),
      );
    }
  }, []);

  useEffect(() => {
    const onPaste = (event: ClipboardEvent): void => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (isDialogOpen() || files.length === 0) return;
      event.preventDefault();
      void addFiles(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles]);

  const buttons = (
    <>
      <Button icon={Type} onClick={() => openDialog({ kind: 'vision' })}>
        {tr('Des mots', 'Words')}
      </Button>
      <Button look="primary" icon={ImagePlus} disabled={busy > 0} onClick={() => file.current?.click()}>
        {busy > 0 ? tr(`Encore ${busy}…`, `${busy} left…`) : tr('Des images', 'Images')}
      </Button>
    </>
  );

  return (
    <div
      className={cx('rounded-card', isOver && 'outline-3 outline-offset-8 outline-accent outline-dashed')}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setOver(false);
        void addFiles([...event.dataTransfer.files]);
      }}
    >
      <input
        ref={file}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => {
          void addFiles([...(event.target.files ?? [])]);
          event.target.value = '';
        }}
      />
      <PageHeader title={tr('Tableau de vision', 'Vision board')}>{visions.length > 0 && buttons}</PageHeader>

      {visions.length === 0 ? (
        <Panel className="pt-4">
          <Empty icon={Images} action={<div className="flex flex-wrap justify-center gap-2">{buttons}</div>}>
            {tr(
              "Mets ici ce que tu veux vivre, réussir ou devenir : une photo, un mot, une phrase. Quand tu ne touches plus à l'application, ton tableau remplit l'écran et te rappelle pourquoi tu avances.",
              'Put here what you want to live, achieve or become: a photo, a word, a sentence. When you stop using the app for a while, your board fills the screen and reminds you why you keep going.',
            )}
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="enter mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <label className="flex items-center gap-2.5">
              <span className="font-medium">{tr('Écran de veille', 'Screensaver')}</span>
              <select
                className="field w-auto"
                value={screensaver ?? ''}
                onChange={(event) => saveSettings({ screensaver: Number(event.target.value) || null })}
              >
                {DELAYS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {tr(`après ${minutes} min`, `after ${minutes} min`)}
                  </option>
                ))}
                <option value="">{tr('jamais', 'never')}</option>
              </select>
            </label>
            {open.length > 0 && (
              <Button
                icon={MonitorPlay}
                aria-label={tr('Voir maintenant', 'Show now')}
                onClick={() => void startScreensaver('manual')}
              >
                {tr('Voir', 'Show')}
                <span className="-ms-1 max-sm:hidden">{tr('maintenant', 'now')}</span>
              </Button>
            )}
          </div>

          {open.length > 0 ? (
            <Board visions={open} />
          ) : (
            <Panel className="pt-4">
              <Empty>{tr('Tout est réalisé. Quelle est la suite ?', 'Everything is done. What comes next?')}</Empty>
            </Panel>
          )}

          {done.length > 0 && (
            <section className="mt-8">
              <h2 className="wide mb-3 text-xl font-bold">
                {tr(
                  `${count(done.length, 'rêve réalisé', 'rêves réalisés')}`,
                  `${count(done.length, 'dream come true', 'dreams come true')}`,
                )}
              </h2>
              <Board visions={done} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Board({ visions }: { visions: VisionRow[] }) {
  return (
    <ul className="columns-2 gap-3 sm:columns-3 sm:gap-4 xl:columns-4">
      {visions.map((vision) => (
        <li key={vision.id} className="mb-3 break-inside-avoid sm:mb-4">
          <button
            type="button"
            aria-label={vision.words || tr('Image sans mots', 'Image without words')}
            className="enter relative block w-full rounded-card text-start shadow-soft transition-[scale,box-shadow] duration-300 ease-glide hover:scale-[1.015] hover:shadow-pop active:scale-[0.985]"
            onClick={() => openDialog({ kind: 'vision', row: vision })}
          >
            <VisionTile vision={vision} />
            {vision.pinned && !vision.done_on && (
              <span className="absolute end-2.5 top-2.5 flex size-7 items-center justify-center rounded-full bg-fill text-fill-ink">
                <Star aria-hidden size={14} fill="currentColor" />
              </span>
            )}
          </button>
          {vision.done_on && <p className="mt-1.5 text-sm text-ink-2">{fullDay(vision.done_on)}</p>}
        </li>
      ))}
    </ul>
  );
}
