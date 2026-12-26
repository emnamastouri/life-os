import { ImagePlus, ListPlus, PartyPopper, RotateCcw, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNow } from '@/data/hooks';
import { VISION_LOOKS, type VisionLook, type VisionRow } from '@/data/schema';
import { store } from '@/data/store';
import { tr } from '@/lib/i18n';
import { shrinkImage } from '@/lib/images';
import { petals } from '@/lib/motion';
import { LOOK_NAMES } from '@/lib/visions';
import { Dialog } from './Dialog';
import { openDialog } from './dialogs';
import { Field, GroupField, Switch } from './fields';
import { removeWithUndo, toast } from './toast';
import { Button, cx } from './ui';

/** The words, the reason and the image of one vision. */
export function VisionDialog({ row, onClose }: { row?: VisionRow; onClose: () => void }) {
  const { today } = useNow();
  const file = useRef<HTMLInputElement>(null);
  const [words, setWords] = useState(row?.words ?? '');
  const [why, setWhy] = useState(row?.why ?? '');
  const [image, setImage] = useState(row?.image ?? '');
  const [look, setLook] = useState<VisionLook>(row?.look ?? 'rose');
  const [pinned, setPinned] = useState(row?.pinned ?? false);
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const values = { words: words.trim(), why: why.trim(), image, look, pinned };
  const isEmpty = !values.words && !image;
  const isChanged = row
    ? (Object.keys(values) as (keyof typeof values)[]).some((key) => values[key] !== row[key])
    : !isEmpty || values.why !== '';

  const pick = async (chosen: File | undefined): Promise<void> => {
    if (!chosen) return;
    setBusy(true);
    setProblem('');
    try {
      setImage(await shrinkImage(chosen));
    } catch (error) {
      setProblem((error as Error).message);
    }
    setBusy(false);
  };

  const finish = (): void => {
    if (!row) return;
    const isDone = row.done_on === null;
    store.update('visions', row.id, { ...values, done_on: isDone ? today : null });
    if (isDone) petals(null, 34);
    toast(
      isDone
        ? tr("Bravo, c'est réalisé !", 'Well done, you made it!')
        : tr('Remis sur le tableau', 'Back on the board'),
      () => store.update('visions', row.id, { done_on: row.done_on }),
    );
    onClose();
  };

  return (
    <Dialog
      title={row ? tr('Ma vision', 'My vision') : tr('Nouvelle vision', 'New vision')}
      onClose={onClose}
      unsaved={isChanged}
      onSubmit={() => {
        if (isEmpty || isBusy) return;
        if (row) store.update('visions', row.id, values);
        else store.create('visions', values);
        onClose();
      }}
      footer={
        <>
          {row && (
            <Button
              look="danger"
              icon={Trash2}
              className="me-auto"
              onClick={() => {
                removeWithUndo('visions', row.id, tr('Vision supprimée', 'Vision deleted'));
                onClose();
              }}
            >
              {tr('Supprimer', 'Delete')}
            </Button>
          )}
          <Button look="primary" type="submit" disabled={isEmpty || isBusy}>
            {row ? tr('Enregistrer', 'Save') : tr('Ajouter', 'Add')}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            void pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        {image ? (
          <div className="grid gap-2">
            <img
              src={image}
              alt={tr("Aperçu de l'image", 'Preview of the image')}
              className="max-h-64 w-full rounded-2xl bg-sunken object-contain"
            />
            <div className="flex flex-wrap gap-2">
              <Button small icon={ImagePlus} disabled={isBusy} onClick={() => file.current?.click()}>
                {tr("Changer l'image", 'Change the image')}
              </Button>
              <Button small look="quiet" onClick={() => setImage('')}>
                {tr("Retirer l'image", 'Remove the image')}
              </Button>
            </div>
          </div>
        ) : (
          <Button
            icon={ImagePlus}
            disabled={isBusy}
            className="min-h-20 w-full border-dashed"
            onClick={() => file.current?.click()}
          >
            {isBusy ? tr('Préparation…', 'Preparing…') : tr('Choisir une image', 'Choose an image')}
          </Button>
        )}
        {problem && (
          <p role="alert" className="text-sm text-bad">
            {problem}
          </p>
        )}
        <Field label={tr('Tes mots', 'Your words')}>
          {(control) => (
            <textarea
              {...control}
              data-autofocus={image && !row ? undefined : ''}
              dir="auto"
              rows={2}
              maxLength={160}
              className="field field-sizing-content min-h-16 text-lg font-semibold"
              placeholder={tr('Soutenir ma thèse', 'Defend my thesis')}
              value={words}
              onChange={(event) => setWords(event.target.value)}
            />
          )}
        </Field>
        <Field
          label={tr("Pourquoi c'est important pour toi", 'Why it matters to you')}
          hint={tr("S'affiche sur l'écran de veille, sous tes mots.", 'Shown on the screensaver, under your words.')}
        >
          {(control) => (
            <textarea
              {...control}
              dir="auto"
              rows={2}
              maxLength={240}
              className="field field-sizing-content min-h-16"
              value={why}
              onChange={(event) => setWhy(event.target.value)}
            />
          )}
        </Field>
        {!image && (
          <GroupField label={tr('Couleur', 'Colour')}>
            <div className="flex flex-wrap gap-2">
              {VISION_LOOKS.map((name) => (
                <button
                  key={name}
                  type="button"
                  data-look={name}
                  title={LOOK_NAMES[name]}
                  aria-label={LOOK_NAMES[name]}
                  aria-pressed={look === name}
                  className={cx(
                    'look size-11 rounded-2xl transition-[scale,outline-color] duration-200 active:scale-95',
                    look === name
                      ? 'outline-3 outline-offset-2 outline-accent'
                      : 'outline-3 outline-offset-2 outline-transparent',
                  )}
                  onClick={() => setLook(name)}
                />
              ))}
            </div>
          </GroupField>
        )}
        <Switch label={tr('En premier sur le tableau', 'First on the board')} checked={pinned} onChange={setPinned} />
        {row && (
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <Button icon={row.done_on ? RotateCcw : PartyPopper} onClick={finish}>
              {row.done_on ? tr('Remettre sur le tableau', 'Put back on the board') : tr("C'est réalisé", 'I made it')}
            </Button>
            {!row.done_on && (
              <Button
                icon={ListPlus}
                onClick={() =>
                  openDialog({
                    kind: 'task',
                    draft: {
                      status: 'todo',
                      notes: values.words && tr(`Pour : ${values.words}`, `For: ${values.words}`),
                    },
                  })
                }
              >
                {tr('Noter un premier pas', 'Note a first step')}
              </Button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
