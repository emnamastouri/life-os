import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Plus,
  ReceiptText,
  TriangleAlert,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarChart } from '@/components/charts';
import { openDialog } from '@/components/dialogs';
import { BillItem } from '@/components/items';
import { toast } from '@/components/toast';
import {
  Badge,
  Button,
  Empty,
  Feature,
  IconButton,
  IconTile,
  PageHeader,
  Panel,
  Row,
  Stat,
  Tabs,
} from '@/components/ui';
import { unpayBill } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { BillRow, Category, TransactionRow } from '@/data/schema';
import {
  addDays,
  addMonths,
  capitalize,
  daysBetween,
  fullDay,
  mediumDay,
  monthOf,
  monthYear,
  shortMonth,
  startOfMonth,
} from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { count, money } from '@/lib/text';
import { useTab } from '@/lib/useTab';
import { Savings } from './budget/Savings';

const TABS = ['mois', 'factures', 'epargne'] as const;

export function Budget() {
  const { today } = useNow();
  const bills = useTable('bills');
  const [tab, setTab] = useTab(TABS, 'mois');
  const pending = bills.filter((bill) => bill.status === 'pending');
  const urgent = pending.filter((bill) => daysBetween(today, bill.due_date) <= 3);

  return (
    <>
      <PageHeader title="Budget">
        {tab === 'epargne' ? (
          <Button look="primary" icon={Plus} onClick={() => openDialog({ kind: 'goal' })}>
            {tr('Objectif', 'Goal')}
          </Button>
        ) : (
          <>
            <Button icon={Plus} onClick={() => openDialog({ kind: 'bill' })}>
              {tr('Facture', 'Bill')}
            </Button>
            <Button look="primary" icon={Plus} onClick={() => openDialog({ kind: 'transaction' })}>
              {tr('Opération', 'Transaction')}
            </Button>
          </>
        )}
      </PageHeader>
      <div className="mb-4">
        <Tabs
          label={tr('Rubrique', 'Section')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'mois', label: tr('Mois', 'Month') },
            { value: 'factures', label: tr('Factures', 'Bills'), count: pending.length },
            { value: 'epargne', label: tr('Épargne', 'Savings') },
          ]}
        />
      </div>
      {tab === 'mois' && urgent.length > 0 && (
        <button
          type="button"
          onClick={() => setTab('factures')}
          className="enter mb-4 flex w-full items-center gap-2.5 rounded-2xl bg-bad-soft px-4 py-3 text-start font-semibold text-bad transition-[filter] hover:brightness-97"
        >
          <TriangleAlert aria-hidden size={18} className="shrink-0" />
          {count(urgent.length, tr('facture à payer', 'bill to pay'), tr('factures à payer', 'bills to pay'))}
          {tr(' dans les 3 jours ou en retard', ' within 3 days or late')}
        </button>
      )}
      {tab === 'mois' && <MonthView />}
      {tab === 'factures' && <Bills bills={bills} />}
      {tab === 'epargne' && <Savings />}
    </>
  );
}

const total = (rows: TransactionRow[], kind: TransactionRow['kind']): number =>
  rows.reduce((sum, row) => (row.kind === kind ? sum + row.amount : sum), 0);

const signed = (value: number, currency: string): string =>
  `${value < 0 ? '−' : ''}${money(Math.abs(value), currency)}`;

const labelOf = (categories: Category[], id: string): string =>
  categories.find((category) => category.id === id)?.label ?? tr('Sans catégorie', 'No category');

function MonthView() {
  const { today } = useNow();
  const settings = useSettings();
  const { currency, income_categories, expense_categories } = settings;
  const transactions = useTable('transactions');
  const goals = useTable('savings_goals');
  const moves = useTable('savings_moves');
  const [first, setFirst] = useState(startOfMonth(today));
  const key = monthOf(first);

  const byMonth = useMemo(() => {
    const map = new Map<string, TransactionRow[]>();
    for (const row of transactions) {
      const month = monthOf(row.date);
      const list = map.get(month);
      if (list) list.push(row);
      else map.set(month, [row]);
    }
    return map;
  }, [transactions]);

  const rows = [...(byMonth.get(key) ?? [])].sort(
    (a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at),
  );
  const income = total(rows, 'income');
  const expense = total(rows, 'expense');
  // The moves of a deleted goal no longer count: its money is available again.
  const saved = moves
    .filter((move) => monthOf(move.date) === key && goals.some((goal) => goal.id === move.goal_id))
    .reduce((sum, move) => sum + move.amount, 0);
  const groups = Array.from({ length: 6 }, (_, i) => {
    const month = addMonths(first, i - 5);
    const list = byMonth.get(monthOf(month)) ?? [];
    return {
      key: month,
      label: shortMonth(month),
      title: capitalize(monthYear(month)),
      values: [total(list, 'income'), total(list, 'expense')],
    };
  });

  return (
    <>
      <div className="mb-3 flex items-center gap-1">
        <IconButton
          icon={ChevronLeft}
          label={tr('Mois précédent', 'Previous month')}
          onClick={() => setFirst(addMonths(first, -1))}
        />
        <IconButton
          icon={ChevronRight}
          label={tr('Mois suivant', 'Next month')}
          onClick={() => setFirst(addMonths(first, 1))}
        />
        <h2 key={first} className="wide value-in ms-1 text-lg font-semibold">
          {capitalize(monthYear(first))}
        </h2>
        {key !== monthOf(today) && (
          <Button small className="ms-auto" onClick={() => setFirst(startOfMonth(today))}>
            {tr('Mois en cours', 'This month')}
          </Button>
        )}
      </div>
      <Feature className="mb-5">
        <div className="px-5 pt-5 sm:px-6">
          <p className="font-medium text-ink-2">{tr('Solde du mois', 'Balance of the month')}</p>
          <p
            key={`${key} ${income - expense}`}
            className="wide value-in text-[44px] leading-[1.1] font-bold sm:text-[56px]"
          >
            {signed(income - expense, currency)}
          </p>
        </div>
        <div className="flex flex-wrap gap-x-10 gap-y-3 px-5 pt-4 pb-5 sm:gap-x-14 sm:px-6">
          <Stat label={tr('Revenus', 'Income')} value={money(income, currency)} />
          <Stat label={tr('Dépenses', 'Expenses')} value={money(expense, currency)} />
          {saved !== 0 && (
            <>
              <Stat
                label={saved > 0 ? tr('Mis de côté', 'Set aside') : tr("Pris sur l'épargne", 'Taken from savings')}
                value={money(Math.abs(saved), currency)}
              />
              <Stat
                label={tr('Reste disponible', 'Left to spend')}
                value={signed(income - expense - saved, currency)}
              />
            </>
          )}
        </div>
      </Feature>

      {transactions.length === 0 ? (
        <Panel className="pt-4">
          <Empty
            icon={Wallet}
            action={
              <Button icon={Plus} onClick={() => openDialog({ kind: 'transaction' })}>
                {tr('Ajouter une opération', 'Add a transaction')}
              </Button>
            }
          >
            {tr(
              "Note tes revenus et tes dépenses. Les factures payées et les séances encaissées s'ajoutent toutes seules.",
              'Note your income and expenses. Paid bills and paid lessons are added on their own.',
            )}
          </Empty>
        </Panel>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <Panel title={tr('Six mois', 'Six months')}>
            <div className="px-4 sm:px-5 pb-4">
              <BarChart
                title={tr('Revenus et dépenses sur six mois', 'Income and expenses over six months')}
                groups={groups}
                series={[tr('Revenus', 'Income'), tr('Dépenses', 'Expenses')]}
                format={(value) => money(value, currency)}
                axis={(value) => (value >= 10_000 ? `${value / 1000}k` : String(value))}
              />
            </div>
          </Panel>
          <Panel title={tr('Dépenses par catégorie', 'Expenses by category')}>
            <Breakdown
              rows={rows.filter((row) => row.kind === 'expense')}
              categories={expense_categories}
              currency={currency}
            />
          </Panel>
          <Panel title={tr('Opérations', 'Transactions')} className="lg:col-span-2">
            {rows.length === 0 ? (
              <Empty>{tr('Aucune opération ce mois-ci.', 'No transaction this month.')}</Empty>
            ) : (
              <ul className="pb-1">
                {rows.map((row) => {
                  const isIncome = row.kind === 'income';
                  const category = labelOf(isIncome ? income_categories : expense_categories, row.category);
                  const Icon = isIncome ? ArrowDownLeft : ArrowUpRight;
                  return (
                    <Row
                      key={row.id}
                      lead={<IconTile icon={Icon} color={isIncome ? 'green' : 'orange'} />}
                      title={row.label || category}
                      onOpen={() => openDialog({ kind: 'transaction', row })}
                      meta={
                        <>
                          <span>{mediumDay(row.date)}</span>
                          {row.label && <span>{category}</span>}
                        </>
                      }
                      end={
                        <span className={isIncome ? 'font-semibold text-good' : 'font-medium'}>
                          {isIncome ? '+' : '−'}
                          {money(row.amount, currency)}
                        </span>
                      }
                    />
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}

/** Each category with its share, and its monthly ceiling when one is set in the settings. */
function Breakdown({
  rows,
  categories,
  currency,
}: {
  rows: TransactionRow[];
  categories: Category[];
  currency: string;
}) {
  const spent = new Map<string, number>();
  for (const row of rows) spent.set(row.category, (spent.get(row.category) ?? 0) + row.amount);
  const lines = [
    ...categories.map(({ id, label, limit }) => ({ id, label, limit, value: spent.get(id) ?? 0 })),
    ...[...spent]
      .filter(([id]) => !categories.some((category) => category.id === id))
      .map(([id, value]) => ({ id, label: tr('Sans catégorie', 'No category'), limit: null, value })),
  ]
    .filter((line) => line.value > 0 || line.limit)
    .sort((a, b) => b.value - a.value);
  if (lines.length === 0) return <Empty>{tr('Aucune dépense ce mois-ci.', 'No expense this month.')}</Empty>;
  const max = Math.max(...lines.map((line) => Math.max(line.value, line.limit ?? 0)));

  return (
    <ul className="grid gap-3.5 px-4 sm:px-5 pt-1 pb-4">
      {lines.map((line) => (
        <li key={line.id}>
          <p className="flex items-center justify-between gap-3">
            <span dir="auto" className="min-w-0 truncate">
              {line.label}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {line.limit !== null && line.value > line.limit && <Badge tone="bad">{tr('Dépassé', 'Over')}</Badge>}
              <span>
                <span className="font-medium">{money(line.value, currency)}</span>
                {line.limit !== null && (
                  <span className="text-ink-2">
                    {tr(' sur ', ' of ')}
                    {money(line.limit, currency)}
                  </span>
                )}
              </span>
            </span>
          </p>
          <span aria-hidden className="relative mt-1.5 block h-2.5">
            <span
              className="grow-wide absolute inset-y-0 start-0 rounded-e-[5px] bg-(--chart-2)"
              style={{ width: `${(line.value / max) * 100}%` }}
            />
            {line.limit !== null && (
              <span
                className="absolute -inset-y-1 border-s-[1.5px] border-dashed border-ink-2"
                style={{ left: `calc(${(line.limit / max) * 100}% - 1.5px)` }}
              />
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Bills({ bills }: { bills: BillRow[] }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const [limit, setLimit] = useState(10);
  const pending = bills
    .filter((bill) => bill.status === 'pending')
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  const paid = bills
    .filter((bill) => bill.status === 'paid')
    .sort((a, b) => (b.paid_on ?? '').localeCompare(a.paid_on ?? ''));
  const month = pending.filter((bill) => bill.due_date <= addDays(today, 30));
  const monthTotal = month.reduce((sum, bill) => sum + bill.amount, 0);

  if (bills.length === 0) {
    return (
      <Panel className="pt-4">
        <Empty
          icon={ReceiptText}
          action={
            <Button icon={Plus} onClick={() => openDialog({ kind: 'bill' })}>
              {tr('Ajouter une facture', 'Add a bill')}
            </Button>
          }
        >
          {tr(
            "Ajoute tes factures et abonnements avec leur échéance. L'alerte passe à l'orange 7 jours avant et au rouge 3 jours avant. Quand tu paies une facture qui se répète, la suivante se crée toute seule.",
            'Add your bills and subscriptions with their due date. The alert turns yellow 7 days before and red 3 days before. When you pay a bill that repeats, the next one is created on its own.',
          )}
        </Empty>
      </Panel>
    );
  }
  return (
    <div className="grid gap-5">
      <Panel
        title={tr('À payer', 'To pay')}
        action={
          <span className="text-sm text-ink-2">
            {money(monthTotal, currency)}
            {tr(' dans les 30 jours', ' in the next 30 days')}
          </span>
        }
      >
        {pending.length === 0 ? (
          <Empty>{tr('Tout est payé.', 'Everything is paid.')}</Empty>
        ) : (
          <ul className="pb-1">
            {pending.map((bill) => (
              <BillItem key={bill.id} bill={bill} />
            ))}
          </ul>
        )}
      </Panel>
      {paid.length > 0 && (
        <Panel title={tr('Payées', 'Paid')}>
          <ul className="pb-1">
            {paid.slice(0, limit).map((bill) => (
              <Row
                key={bill.id}
                lead={<IconTile icon={CheckCheck} color="green" />}
                title={bill.title}
                meta={
                  <>
                    <span>{money(bill.amount, currency)}</span>
                    {bill.paid_on && (
                      <span>
                        {tr('Payée le ', 'Paid on ')}
                        {fullDay(bill.paid_on)}
                      </span>
                    )}
                  </>
                }
                end={
                  <Button
                    small
                    look="quiet"
                    onClick={() => {
                      unpayBill(bill);
                      toast(tr('Paiement annulé', 'Payment undone'));
                    }}
                  >
                    {tr('Annuler', 'Undo')}
                  </Button>
                }
              />
            ))}
          </ul>
          {paid.length > limit && (
            <div className="border-t border-line p-2">
              <Button look="quiet" small onClick={() => setLimit(limit + 20)}>
                {tr('Voir plus', 'Show more')}
              </Button>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
