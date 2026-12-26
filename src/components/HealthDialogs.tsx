import { Droplet, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { endCycle, saveHealthDay, saveSettings, startCycle } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import { SYMPTOMS, type CycleRow, type Day, type Symptom } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, capitalize, daysBetween, fullDay, longDay } from '@/lib/dates';
import { kilos, lowestWeight, readCycles, readWeight } from '@/lib/health';
import { tr } from '@/lib/i18n';
import { FLOW_NAMES, SYMPTOM_NAMES } from '@/lib/labels';
import { count } from '@/lib/text';
import { Dialog } from './Dialog';
import { AmountInput, Choice, Field, GroupField, IntegerInput } from './fields';
import { removeWithUndo, toast } from './toast';
import { Button, cx } from './ui';

export const isWeight = (kg: number | null): kg is number => kg !== null && kg >= 20 && kg <= 400;
export const weightHint = tr(
  'Écris ton poids en kilos, par exemple 68,5.',
  'Type your weight in kilos, for example 68.5.',
);

/** The first and last days of one period. */
export function CycleDialog({ row, start, onClose }: { row?: CycleRow; start?: Day; onClose: () => void }) {
  const { today } = useNow();
  const cycles = useTable('cycles');
  const [from, setFrom] = useState<Day | null>(row?.start_on ?? start ?? today);
  const [to, setTo] = useState<Day | null>(row?.end_on ?? null);
  const [notes, setNotes] = useState(row?.notes ?? '');
  const [problem, setProblem] = useState<{ from?: string; to?: string }>({});

  const check = (): typeof problem => {
    if (!from) return { from: tr('Indique le premier jour.', 'Enter the first day.') };
    if (from > today) return { from: tr('Ce jour est dans le futur.', 'This day is in the future.') };
    if (to && to < from)
      return { to: tr('Le dernier jour vient après le premier.', 'The last day comes after the first.') };
    if (to && to > today) return { to: tr("Laisse vide tant qu'elles durent.", 'Leave it empty while it lasts.') };
    const other = cycles.find(
      (cycle) => cycle.id !== row?.id && cycle.start_on <= (to ?? from) && (cycle.end_on ?? cycle.start_on) >= from,
    );
    return other
      ? {
          from: tr(
            `Ces jours sont déjà notés, avec les règles du ${fullDay(other.start_on)}.`,
            `These days are already noted, with the period of ${fullDay(other.start_on)}.`,
          ),
        }
      : {};
  };

  return (
    <Dialog
      title={row ? tr('Modifier ces règles', 'Edit this period') : tr('Noter des règles', 'Note a period')}
      onClose={onClose}
      unsaved={row ? from !== row.start_on || to !== row.end_on || notes !== row.notes : to !== null || notes !== ''}
      onSubmit={() => {
        const found = check();
        setProblem(found);
        if (Object.keys(found).length > 0 || !from) return;
        const values = { start_on: from, end_on: to, notes: notes.trim() };
        if (row) store.update('cycles', row.id, values);
        else {
          startCycle(from);
          store.update('cycles', store.list('cycles').find((cycle) => cycle.start_on === from)!.id, values);
        }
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
                removeWithUndo('cycles', row.id, tr('Règles supprimées', 'Period deleted'));
                onClose();
              }}
            >
              {tr('Supprimer', 'Delete')}
            </Button>
          )}
          <Button look="primary" type="submit">
            {row ? tr('Enregistrer', 'Save') : tr('Ajouter', 'Add')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
        <Field label={tr('Premier jour', 'First day')} error={problem.from}>
          {(control) => (
            <input
              {...control}
              type="date"
              max={today}
              className="field"
              value={from ?? ''}
              onChange={(event) => setFrom(event.target.value || null)}
            />
          )}
        </Field>
        <Field
          label={tr('Dernier jour', 'Last day')}
          error={problem.to}
          hint={
            from && to && to >= from
              ? count(daysBetween(from, to) + 1, tr('jour', 'day'))
              : tr("Vide tant qu'elles durent", 'Empty while it lasts')
          }
        >
          {(control) => (
            <input
              {...control}
              type="date"
              max={today}
              className="field"
              value={to ?? ''}
              onChange={(event) => setTo(event.target.value || null)}
            />
          )}
        </Field>
        <Field label="Notes" className="col-span-2">
          {(control) => (
            <textarea
              {...control}
              dir="auto"
              rows={2}
              className="field field-sizing-content min-h-16"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

/** Everything about one day: weight, flow, symptoms and a few words. */
export function HealthDayDialog({ date, onClose }: { date: Day; onClose: () => void }) {
  const { today } = useNow();
  const row = useTable('health_days').find((day) => day.date === date);
  const cycles = readCycles(useTable('cycles'), today);
  const during = cycles.list.find((cycle) => cycle.row.start_on <= date && cycle.end >= date);
  // The day after an open period, or later: it may be its last day.
  const open = cycles.list.find((cycle) => cycle.row.end_on === null && cycle.row.start_on <= date)?.row;

  const [weight, setWeight] = useState<number | null>(row?.weight ?? null);
  const [flow, setFlow] = useState(row?.flow ?? 0);
  const [symptoms, setSymptoms] = useState<Symptom[]>(row?.symptoms ?? []);
  const [notes, setNotes] = useState(row?.notes ?? '');
  const [error, setError] = useState<string>();

  const same = (list: Symptom[]): boolean =>
    list.length === symptoms.length && list.every((name) => symptoms.includes(name));
  const isChanged =
    weight !== (row?.weight ?? null) ||
    flow !== (row?.flow ?? 0) ||
    notes !== (row?.notes ?? '') ||
    !same(row?.symptoms ?? []);
  const save = (): boolean => {
    if (weight !== null && !isWeight(weight)) {
      setError(weightHint);
      return false;
    }
    if (isChanged) saveHealthDay(date, { weight, flow, symptoms, notes });
    return true;
  };

  return (
    <Dialog
      title={capitalize(longDay(date))}
      onClose={onClose}
      unsaved={isChanged}
      onSubmit={() => save() && onClose()}
      footer={
        <Button look="primary" type="submit">
          {tr('Enregistrer', 'Save')}
        </Button>
      }
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-sunken px-4 py-3">
          <p className="me-auto flex items-center gap-2 font-medium">
            <Droplet
              aria-hidden
              size={18}
              className={during ? 'text-accent' : 'text-ink-3'}
              fill={during ? 'currentColor' : 'none'}
            />
            {during
              ? tr(
                  `Règles, jour ${daysBetween(during.row.start_on, date) + 1}`,
                  `Period, day ${daysBetween(during.row.start_on, date) + 1}`,
                )
              : tr('Pas de règles notées', 'No period noted')}
          </p>
          {open && (
            <Button
              small
              onClick={() => {
                if (save()) toast(tr('Dernier jour noté', 'Last day noted'), endCycle(open, date));
              }}
            >
              {tr("C'est le dernier jour", 'This is the last day')}
            </Button>
          )}
          {!during && !open && (
            <Button
              small
              onClick={() => {
                if (save()) toast(tr('Premier jour noté', 'First day noted'), startCycle(date));
              }}
            >
              {tr("C'est le premier jour", 'This is the first day')}
            </Button>
          )}
        </div>
        {(during || flow > 0) && (
          <GroupField label={tr('Flux', 'Flow')}>
            <Choice
              value={flow}
              options={FLOW_NAMES.map((label, value) => ({ value: value as typeof flow, label }))}
              onChange={setFlow}
            />
          </GroupField>
        )}
        <GroupField label={tr('Comment tu te sens', 'How you feel')}>
          <div className="flex flex-wrap gap-1.5">
            {SYMPTOMS.map((name) => {
              const isOn = symptoms.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={isOn}
                  className={cx(
                    'min-h-10 rounded-full border px-3.5 text-sm font-semibold transition-[background-color,border-color,color,scale] duration-200 active:scale-95 sm:min-h-9',
                    isOn
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink',
                  )}
                  onClick={() => setSymptoms(isOn ? symptoms.filter((other) => other !== name) : [...symptoms, name])}
                >
                  {SYMPTOM_NAMES[name]}
                </button>
              );
            })}
          </div>
        </GroupField>
        <Field label={tr('Poids', 'Weight')} error={error} className="max-w-48">
          {(control) => (
            <AmountInput
              {...control}
              unit="kg"
              value={weight}
              onChange={(value) => {
                setWeight(value);
                setError(undefined);
              }}
            />
          )}
        </Field>
        <Field label="Notes">
          {(control) => (
            <textarea
              {...control}
              dir="auto"
              rows={2}
              className="field field-sizing-content min-h-16"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

export function WeightGoalDialog({ onClose }: { onClose: () => void }) {
  const { today } = useNow();
  const { weight_goal: before } = useSettings();
  const { last, list } = readWeight(useTable('health_days'), before);
  const [start, setStart] = useState<number | null>(before?.start ?? last?.kg ?? null);
  const [goal, setGoal] = useState<number | null>(before?.goal ?? null);
  const [height, setHeight] = useState<number | null>(before?.height ?? null);
  const [problem, setProblem] = useState<{ start?: string; goal?: string; height?: string }>({});
  const isTall = height !== null && height >= 100 && height <= 230;
  const lowest = isTall ? lowestWeight(height) : null;
  // The way is counted from the day the starting weight was measured.
  const since = (kg: number): Day =>
    before?.start === kg ? before.since : ([...list].reverse().find((one) => one.kg === kg)?.date ?? today);

  return (
    <Dialog
      title={tr('Mon objectif de poids', 'My weight goal')}
      onClose={onClose}
      unsaved={
        goal !== (before?.goal ?? null) ||
        height !== (before?.height ?? null) ||
        start !== (before?.start ?? last?.kg ?? null)
      }
      onSubmit={() => {
        const found: typeof problem = {};
        if (!isWeight(start)) found.start = weightHint;
        if (!isWeight(goal)) found.goal = weightHint;
        else if (goal === start) found.goal = tr("C'est ton poids de départ.", 'This is your starting weight.');
        if (height !== null && !isTall)
          found.height = tr('En centimètres, par exemple 165.', 'In centimetres, for example 165.');
        setProblem(found);
        if (Object.keys(found).length > 0 || !isWeight(start) || !isWeight(goal)) return;
        saveSettings({ weight_goal: { start, goal, since: since(start), height } });
        onClose();
      }}
      footer={
        <>
          {before && (
            <Button
              look="danger"
              icon={Trash2}
              className="me-auto"
              onClick={() => {
                saveSettings({ weight_goal: null });
                toast(tr('Objectif supprimé', 'Goal deleted'), () => saveSettings({ weight_goal: before }));
                onClose();
              }}
            >
              {tr('Supprimer', 'Delete')}
            </Button>
          )}
          <Button look="primary" type="submit">
            {tr('Enregistrer', 'Save')}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 items-start gap-x-3 gap-y-4">
        <Field label={tr('Poids de départ', 'Starting weight')} error={problem.start}>
          {(control) => <AmountInput {...control} unit="kg" value={start} onChange={setStart} />}
        </Field>
        <Field label={tr('Poids souhaité', 'Goal weight')} error={problem.goal}>
          {(control) => <AmountInput {...control} data-autofocus="" unit="kg" value={goal} onChange={setGoal} />}
        </Field>
        <Field
          label={tr('Taille en cm (facultatif)', 'Height in cm (optional)')}
          error={problem.height}
          hint={tr(
            "Sert seulement à vérifier que l'objectif reste sain.",
            'Only used to check that the goal stays healthy.',
          )}
          className="col-span-2"
        >
          {(control) => <IntegerInput {...control} value={height} onChange={setHeight} />}
        </Field>
        {lowest !== null && isWeight(goal) && goal < lowest && (
          <p role="status" className="col-span-2 rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">
            {tr(
              `Pour ta taille, un poids sain commence vers ${kilos(lowest)}. Choisis un objectif plus haut, ou parles-en d'abord à un médecin.`,
              `For your height, a healthy weight starts around ${kilos(lowest)}. Choose a higher goal, or talk to a doctor first.`,
            )}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** Used by the page as well: yesterday, or the first day when it has just started. */
export const dayBefore = (cycle: CycleRow, today: Day): Day | null => {
  const yesterday = addDays(today, -1);
  return yesterday >= cycle.start_on ? yesterday : null;
};
