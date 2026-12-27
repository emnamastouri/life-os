import { useState } from 'react';
import { moveSavings, spendSavings } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { Day, Fields, SavingsGoalRow } from '@/data/schema';
import { own } from '@/lib/arabic';
import { shortDay, today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { goalDate, savedByGoal, savingPace } from '@/lib/savings';
import { petals } from '@/lib/motion';
import { money, roundMoney } from '@/lib/text';
import { Dialog } from './Dialog';
import { AmountInput, Field } from './fields';
import { RowForm } from './RowForm';
import { toast } from './toast';
import { Button } from './ui';

export function GoalForm({
  row,
  draft,
  onClose,
}: {
  row?: SavingsGoalRow;
  draft?: Partial<Fields<'savings_goals'>>;
  onClose: () => void;
}) {
  const { today: now } = useNow();
  const goals = useTable('savings_goals');
  const allWishes = useTable('wishes');
  const allEvents = useTable('events');
  // One goal per wish and per event.
  const isFree = (key: 'wish_id' | 'event_id', id: string): boolean =>
    !goals.some((goal) => goal[key] === id && goal.id !== row?.id && goal.status === 'open');
  const wishes = allWishes.filter(
    (wish) => wish.id === row?.wish_id || (wish.status === 'open' && isFree('wish_id', wish.id)),
  );
  const events = allEvents
    .filter(
      (event) =>
        event.id === row?.event_id || (event.repeat === 'none' && event.date >= now && isFree('event_id', event.id)),
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <RowForm
      table="savings_goals"
      row={row}
      draft={draft}
      onClose={onClose}
      titles={{
        create: tr("Nouvel objectif d'épargne", 'New savings goal'),
        edit: tr("Modifier l'objectif", 'Edit goal'),
        removed:
          row?.status === 'done'
            ? tr('Objectif supprimé', 'Goal deleted')
            : tr('Objectif supprimé, la somme redevient disponible', 'Goal deleted, the money is available again'),
      }}
      fields={[
        {
          key: 'wish_id',
          label: tr('Pour une envie', 'For a wish'),
          type: 'select',
          empty: tr('Aucune', 'None'),
          options: wishes.map(({ id, title }) => ({ id, label: title, limit: null })),
          half: true,
          when: () => wishes.length > 0,
        },
        {
          key: 'event_id',
          label: tr('Pour un événement', 'For an event'),
          type: 'select',
          empty: tr('Aucun', 'None'),
          options: events.map(({ id, title, date }) => ({ id, label: `${title}, ${shortDay(date)}`, limit: null })),
          half: true,
          when: () => events.length > 0,
        },
        {
          key: 'title',
          label: tr('Nom', 'Name'),
          type: 'text',
          required: true,
          placeholder: tr('Voyage, ordinateur, mariage…', 'Trip, computer, wedding…'),
        },
        {
          key: 'target',
          label: tr('Somme à réunir', 'Amount to reach'),
          type: 'amount',
          half: true,
          hint: tr('Vide : sans objectif précis', 'Empty: no precise target'),
        },
        {
          key: 'target_date',
          label: tr('Pour quand ?', 'By when?'),
          type: 'date',
          half: true,
          when: (v) => !events.some((event) => event.id === v.event_id),
        },
        { key: 'notes', label: 'Notes', type: 'long' },
      ]}
      derive={(values, changed) => {
        const wish = changed === 'wish_id' && wishes.find((item) => item.id === values.wish_id);
        if (wish) {
          return {
            title: wish.title,
            target: wish.price ?? values.target,
            target_date: wish.target_date ?? values.target_date,
            event_id: null,
          };
        }
        const event = changed === 'event_id' && events.find((item) => item.id === values.event_id);
        return event ? { title: event.title, target_date: event.date, wish_id: null } : {};
      }}
      prepare={(values) => ({ ...values, target: values.target || null })}
    />
  );
}

/** Set money aside for a goal, or take some back. */
export function MoveDialog({
  goal,
  direction,
  onClose,
}: {
  goal: SavingsGoalRow;
  direction: 'in' | 'out';
  onClose: () => void;
}) {
  const { currency } = useSettings();
  const events = useTable('events');
  const saved = savedByGoal(useTable('savings_moves')).get(goal.id) ?? 0;
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState<Day>(today());
  const [note, setNote] = useState('');
  const isIn = direction === 'in';
  const missing = goal.target === null ? 0 : roundMoney(goal.target - saved);
  const pace = savingPace(missing, today(), goalDate(goal, events));
  const isTooMuch = !isIn && amount !== null && amount > saved;
  const isValid = amount !== null && amount > 0 && !isTooMuch && date !== '';
  // Ready-made sums, to save typing.
  const proposals = isIn
    ? [
        ...(pace && pace.amount < missing
          ? [
              {
                label: tr(`Conseillé : ${money(pace.amount, currency)}`, `Suggested: ${money(pace.amount, currency)}`),
                value: pace.amount,
              },
            ]
          : []),
        ...(missing > 0
          ? [
              {
                label: tr(
                  `Tout ce qui manque : ${money(missing, currency)}`,
                  `Everything missing: ${money(missing, currency)}`,
                ),
                value: missing,
              },
            ]
          : []),
      ]
    : saved > 0
      ? [{ label: tr(`Tout : ${money(saved, currency)}`, `Everything: ${money(saved, currency)}`), value: saved }]
      : [];

  return (
    <Dialog
      title={
        isIn
          ? tr(`Mettre de côté pour ${own(goal.title)}`, `Set aside for ${own(goal.title)}`)
          : tr(`Retirer de l'épargne : ${own(goal.title)}`, `Take out of savings: ${own(goal.title)}`)
      }
      onClose={onClose}
      unsaved={amount !== null || note !== ''}
      onSubmit={() => {
        if (!isValid) return;
        toast(
          isIn
            ? tr('Somme mise de côté', 'Money set aside')
            : tr('Somme de nouveau disponible', 'Money available again'),
          moveSavings(goal, { amount: isIn ? amount : -amount, date, note: note.trim() }),
        );
        if (isIn && missing > 0 && amount >= missing) petals(null, 36);
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!isValid}>
          {isIn ? tr('Mettre de côté', 'Set aside') : tr('Retirer', 'Take out')}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field
          label={tr('Somme', 'Amount')}
          error={
            isTooMuch
              ? tr(`Il y a ${money(saved, currency)} de côté.`, `${money(saved, currency)} is set aside.`)
              : undefined
          }
          hint={tr(`Déjà de côté : ${money(saved, currency)}`, `Already set aside: ${money(saved, currency)}`)}
        >
          {(control) => <AmountInput {...control} data-autofocus value={amount} onChange={setAmount} />}
        </Field>
        <DateField label={tr('Le', 'On')} value={date} onChange={setDate} />
        {proposals.length > 0 && (
          <div className="col-span-2 flex flex-wrap gap-2">
            {proposals.map((proposal) => (
              <Button key={proposal.label} small onClick={() => setAmount(proposal.value)}>
                {proposal.label}
              </Button>
            ))}
          </div>
        )}
        <Field label={tr('Note (facultatif)', 'Note (optional)')} className="col-span-2">
          {(control) => (
            <input
              {...control}
              dir="auto"
              className="field"
              autoComplete="off"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
          )}
        </Field>
      </div>
    </Dialog>
  );
}

/** The goal is reached: turn it into an expense paid with the savings. */
export function SpendDialog({ goal, onClose }: { goal: SavingsGoalRow; onClose: () => void }) {
  const { currency, expense_categories } = useSettings();
  const saved = savedByGoal(useTable('savings_moves')).get(goal.id) ?? 0;
  const [amount, setAmount] = useState<number | null>(goal.target ?? (saved > 0 ? saved : null));
  const [date, setDate] = useState<Day>(today());
  const [category, setCategory] = useState('leisure');
  const isValid = amount !== null && amount > 0 && date !== '';
  const difference = isValid ? roundMoney(amount - saved) : 0;

  return (
    <Dialog
      title={tr(`Payer ${own(goal.title)}`, `Pay for ${own(goal.title)}`)}
      onClose={onClose}
      onSubmit={() => {
        if (!isValid) return;
        toast(
          tr('Payé et ajouté aux dépenses', 'Paid and added to your expenses'),
          spendSavings(goal, { amount, date, category }),
        );
        petals(null, 36);
        onClose();
      }}
      footer={
        <Button look="primary" type="submit" disabled={!isValid}>
          {tr("C'est payé", "It's paid")}
        </Button>
      }
    >
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        <Field label={tr('Prix payé', 'Price paid')}>
          {(control) => <AmountInput {...control} data-autofocus value={amount} onChange={setAmount} />}
        </Field>
        <DateField label={tr('Le', 'On')} value={date} onChange={setDate} />
        <Field label={tr('Catégorie de dépense', 'Expense category')} className="col-span-2">
          {(control) => (
            <select
              {...control}
              className="field"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              {!expense_categories.some(({ id }) => id === category) && (
                <option value={category}>{tr('Choisir…', 'Choose…')}</option>
              )}
              {expense_categories.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          )}
        </Field>
        {isValid && (
          <p className="col-span-2 text-ink-2" role="status">
            {money(Math.min(amount, saved), currency)}
            {tr(' viennent de ton épargne', ' come from your savings')}
            {difference > 0
              ? tr(
                  ` et ${money(difference, currency)} du budget du mois.`,
                  ` and ${money(difference, currency)} from this month's budget.`,
                )
              : difference < 0
                ? tr(
                    `. Les ${money(-difference, currency)} restants redeviennent disponibles.`,
                    `. The remaining ${money(-difference, currency)} is available again.`,
                  )
                : '.'}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function DateField({ label, value, onChange }: { label: string; value: Day; onChange: (day: Day) => void }) {
  return (
    <Field label={label}>
      {(control) => (
        <input
          {...control}
          type="date"
          className="field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}
