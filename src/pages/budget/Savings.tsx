import { CheckCheck, PiggyBank, X } from 'lucide-react';
import { useMemo } from 'react';
import { openDialog } from '@/components/dialogs';
import { toast } from '@/components/toast';
import {
  Badge,
  Button,
  DueBadge,
  Empty,
  Feature,
  IconButton,
  IconTile,
  Meter,
  Panel,
  Row,
  Stat,
} from '@/components/ui';
import { reopenSavings } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { SavingsGoalRow, SavingsMoveRow } from '@/data/schema';
import { store } from '@/data/store';
import { fullDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { goalDate, savedByGoal, savingPace } from '@/lib/savings';
import { count, money, roundMoney } from '@/lib/text';

export function Savings() {
  const { currency } = useSettings();
  const goals = useTable('savings_goals');
  const moves = useTable('savings_moves');
  const events = useTable('events');
  const saved = useMemo(() => savedByGoal(moves), [moves]);

  if (goals.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          icon={PiggyBank}
          action={
            <Button icon={PiggyBank} onClick={() => openDialog({ kind: 'goal' })}>
              {tr('Créer un objectif', 'Create a goal')}
            </Button>
          }
        >
          {tr(
            "Mets de l'argent de côté pour un événement ou une chose que tu souhaites. Tu ajoutes la somme que tu veux, quand tu peux. L'argent de côté n'est pas une dépense : il est seulement retiré de ce qui reste disponible dans le mois.",
            'Set money aside for an event or something you wish for. Add any amount, whenever you can. Money set aside is not an expense: it is only taken out of what is left for the month.',
          )}
        </Empty>
      </Panel>
    );
  }

  const open = goals
    .filter((goal) => goal.status === 'open')
    .sort(
      (a, b) =>
        (goalDate(a, events) ?? '9').localeCompare(goalDate(b, events) ?? '9') || a.title.localeCompare(b.title),
    );
  const done = goals
    .filter((goal) => goal.status === 'done')
    .sort((a, b) => (b.done_on ?? '').localeCompare(a.done_on ?? ''));
  const total = open.reduce((sum, goal) => sum + (saved.get(goal.id) ?? 0), 0);
  const missing = open.reduce((sum, goal) => sum + Math.max(0, (goal.target ?? 0) - (saved.get(goal.id) ?? 0)), 0);

  return (
    <div className="grid gap-5">
      <Feature>
        <div className="flex flex-wrap gap-x-14 gap-y-4 p-5 sm:p-6">
          <Stat label={tr('Argent de côté', 'Money set aside')} value={money(total, currency)} />
          <Stat label={tr('Encore à réunir', 'Still to reach')} value={money(missing, currency)} />
        </div>
      </Feature>
      {open.length > 0 && (
        <ul className="grid items-start gap-5 lg:grid-cols-2">
          {open.map((goal) => (
            <li key={goal.id}>
              <GoalCard
                goal={goal}
                saved={saved.get(goal.id) ?? 0}
                moves={moves.filter((move) => move.goal_id === goal.id)}
              />
            </li>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <Panel title={tr('Réalisés', 'Achieved')}>
          <ul className="pb-1">
            {done.map((goal) => (
              <Row
                key={goal.id}
                lead={<IconTile icon={CheckCheck} color="green" />}
                title={goal.title}
                onOpen={() => openDialog({ kind: 'goal', row: goal })}
                meta={
                  goal.done_on && (
                    <span>
                      {tr('Payé le ', 'Paid on ')}
                      {fullDay(goal.done_on)}
                    </span>
                  )
                }
                end={
                  <Button
                    small
                    look="quiet"
                    onClick={() => {
                      reopenSavings(goal);
                      toast(
                        tr(
                          'Dépense annulée, la somme est de nouveau de côté',
                          'Expense undone, the money is set aside again',
                        ),
                      );
                    }}
                  >
                    {tr('Annuler', 'Undo')}
                  </Button>
                }
              />
            ))}
          </ul>
        </Panel>
      )}
    </div>
  );
}

function GoalCard({ goal, saved, moves }: { goal: SavingsGoalRow; saved: number; moves: SavingsMoveRow[] }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const events = useTable('events');
  const wishes = useTable('wishes');
  const date = goalDate(goal, events);
  const missing = goal.target === null ? null : roundMoney(goal.target - saved);
  const isReached = missing !== null && missing <= 0;
  const pace = savingPace(missing ?? 0, today, date);
  const reason = wishes.some((wish) => wish.id === goal.wish_id)
    ? tr('Envie', 'Wish')
    : events.some((event) => event.id === goal.event_id)
      ? tr('Événement', 'Event')
      : null;
  const history = [...moves].sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at));

  return (
    <Panel>
      <div className="grid gap-3.5 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3>
              <button
                type="button"
                dir="auto"
                className="rounded text-start text-lg font-semibold wrap-anywhere hover:text-accent"
                onClick={() => openDialog({ kind: 'goal', row: goal })}
              >
                {goal.title}
              </button>
            </h3>
            {(reason || date) && (
              <p className="text-sm text-ink-2">
                {[reason, date && tr(`pour le ${fullDay(date)}`, `for ${fullDay(date)}`)].filter(Boolean).join(', ')}
              </p>
            )}
          </div>
          {isReached ? (
            <Badge tone="good">{tr('Somme réunie', 'Goal reached')}</Badge>
          ) : (
            date &&
            (date < today ? (
              <Badge tone="warn">{tr('Date passée', 'Date passed')}</Badge>
            ) : (
              <DueBadge day={date} today={today} />
            ))
          )}
        </div>

        <div>
          <p className="mb-1.5">
            <span key={saved} className="wide value-in inline-block text-[28px] leading-tight font-semibold">
              {money(saved, currency)}
            </span>
            {goal.target !== null && (
              <span className="text-ink-2">
                {tr(' sur ', ' of ')}
                {money(goal.target, currency)}
              </span>
            )}
          </p>
          {goal.target !== null && (
            <Meter
              value={saved}
              max={goal.target}
              label={tr(`Épargne pour ${goal.title}`, `Savings for ${goal.title}`)}
            />
          )}
          {missing !== null && missing > 0 && (
            <p className="mt-1.5 text-sm text-ink-2">
              {tr('Il manque ', 'Still missing ')}
              {money(missing, currency)}
              {pace &&
                tr(
                  `, soit environ ${money(pace.amount, currency)} par ${pace.every === 'week' ? 'semaine' : 'mois'}`,
                  `, about ${money(pace.amount, currency)} a ${pace.every === 'week' ? 'week' : 'month'}`,
                )}
              .
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            small
            look={isReached ? 'plain' : 'primary'}
            onClick={() => openDialog({ kind: 'save', goal, direction: 'in' })}
          >
            {tr('Mettre de côté', 'Set aside')}
          </Button>
          <Button small look={isReached ? 'primary' : 'plain'} onClick={() => openDialog({ kind: 'spend', goal })}>
            {tr('Payer', 'Pay')}
          </Button>
          {saved > 0 && (
            <Button small look="quiet" onClick={() => openDialog({ kind: 'save', goal, direction: 'out' })}>
              {tr('Retirer', 'Take out')}
            </Button>
          )}
        </div>

        {history.length > 0 && (
          <details>
            <summary className="w-fit rounded text-sm text-ink-2">
              {count(history.length, tr('mouvement', 'entry'), tr('mouvements', 'entries'))}
            </summary>
            <ul className="mt-1 divide-y divide-line">
              {history.map((move) => (
                <li key={move.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 py-1.5">
                    {fullDay(move.date)}
                    {move.note && (
                      <span dir="auto" className="text-ink-2">
                        {' '}
                        {move.note}
                      </span>
                    )}
                  </span>
                  <span className={move.amount > 0 ? 'font-medium text-good' : 'font-medium'}>
                    {move.amount > 0 ? '+' : '−'}
                    {money(Math.abs(move.amount), currency)}
                  </span>
                  <IconButton
                    icon={X}
                    size={16}
                    label={tr(
                      `Supprimer le mouvement du ${fullDay(move.date)}`,
                      `Delete the entry of ${fullDay(move.date)}`,
                    )}
                    onClick={() => {
                      store.remove('savings_moves', move.id);
                      toast(tr('Mouvement supprimé', 'Entry deleted'), () => store.restore('savings_moves', move.id));
                    }}
                  />
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </Panel>
  );
}
