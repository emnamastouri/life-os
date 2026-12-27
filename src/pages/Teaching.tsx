import { GraduationCap, HandCoins, Landmark, Plus, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { OwedPanel } from '@/components/OwedPanel';
import { toast } from '@/components/toast';
import { Badge, Button, Empty, Feature, IconTile, PageHeader, Panel, Row, Stat, Tabs } from '@/components/ui';
import { unpayLesson } from '@/data/actions';
import { useNow, usePeriods, useSettings, useTable } from '@/data/hooks';
import type { LessonRow, StudentRow } from '@/data/schema';
import { capitalize, duration, mediumDay, monthOf, monthYear } from '@/lib/dates';
import { earnedByLesson, hourlyRates } from '@/lib/earnings';
import { tr } from '@/lib/i18n';
import { STUDENT_KINDS, WORK_KINDS, workCount } from '@/lib/labels';
import { listDebts, totalOwed, workOutside } from '@/lib/periods';
import { count, money } from '@/lib/text';
import { useTab } from '@/lib/useTab';
import { PeriodPanel } from './teaching/Periods';

const TABS = ['seances', 'fiches'] as const;

export function Teaching() {
  const [tab, setTab] = useTab(TABS, 'seances');
  const students = useTable('students');
  return (
    <>
      <PageHeader title={tr('Enseignement', 'Teaching')}>
        {(tab === 'fiches' || students.length === 0) && (
          <Button icon={UserPlus} onClick={() => openDialog({ kind: 'student' })}>
            {tr('Nouvelle fiche', 'New student')}
          </Button>
        )}
        {students.length > 0 && (
          <>
            <Button icon={HandCoins} onClick={() => openDialog({ kind: 'collect' })}>
              {tr('Somme reçue', 'Payment')}
            </Button>
            <Button look="primary" icon={Plus} onClick={() => openDialog({ kind: 'lesson' })}>
              {tr('Séance ou travail', 'Lesson or work')}
            </Button>
          </>
        )}
      </PageHeader>
      {students.length === 0 ? (
        <Panel className="pt-4">
          <Empty
            action={
              <Button icon={UserPlus} onClick={() => openDialog({ kind: 'student' })}>
                {tr('Créer la première fiche', 'Add the first student')}
              </Button>
            }
          >
            {tr(
              "Crée une fiche par élève, par groupe ou par établissement. Note chaque séance faite, sans montant si tu ne le connais pas. Quand tu reçois une somme, indique les séances qu'elle paie : l'application calcule ce que rapporte vraiment une heure, selon la matière et le lieu.",
              'Add each student, group or institution. Log every lesson, without an amount if you do not know it. When you receive money, say which lessons it pays for: the app works out what an hour really earns, by subject and place.',
            )}
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="mb-4">
            <Tabs
              label={tr('Rubrique', 'Section')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'seances', label: tr('Séances', 'Lessons') },
                { value: 'fiches', label: tr('Élèves et établissements', 'Students and institutions') },
              ]}
            />
          </div>
          {tab === 'seances' ? (
            <Lessons students={students} />
          ) : (
            <Students students={students} onPeriod={() => setTab('seances')} />
          )}
        </>
      )}
    </>
  );
}

function Lessons({ students }: { students: StudentRow[] }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const lessons = useTable('lessons');
  const transactions = useTable('transactions');
  const periods = usePeriods();

  const [limit, setLimit] = useState(3);
  const { month, received, unpaid, owed, months, earned, checked } = useMemo(() => {
    const byMonth = new Map<string, LessonRow[]>();
    for (const lesson of [...lessons].sort((a, b) => b.date.localeCompare(a.date))) {
      const key = monthOf(lesson.date);
      byMonth.set(key, [...(byMonth.get(key) ?? []), lesson]);
    }
    const running = periods.filter((period) => !period.isSettled);
    return {
      month: byMonth.get(monthOf(today)) ?? [],
      received: transactions
        .filter((row) => row.student_id && monthOf(row.date) === monthOf(today))
        .reduce((total, row) => total + row.amount, 0),
      unpaid: [...workOutside(lessons, periods), ...running.flatMap((period) => period.lessons)],
      owed: totalOwed(listDebts(periods, lessons)),
      months: [...byMonth],
      earned: earnedByLesson(lessons, transactions, periods),
      // Lessons of a period, and whether it is paid: they have no payment of their own to undo.
      checked: new Map(
        periods.flatMap((period) => period.lessons.map((lesson) => [lesson.id, period.isSettled] as const)),
      ),
    };
  }, [lessons, transactions, periods, today]);
  const schools = students
    .filter((student) => periods.some((period) => period.row.student_id === student.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const canStart = schools.length === 0 && students.some((student) => student.kind === 'institution' && student.active);

  return (
    <div className="grid gap-5">
      <Feature>
        <div className="flex flex-wrap gap-x-14 gap-y-4 p-5 sm:p-6">
          <Stat
            label={tr('Fait ce mois-ci', 'Done this month')}
            value={duration(totalMinutes(month))}
            note={month.length > 0 ? workCount(month) : undefined}
          />
          <Stat label={tr('Reçu ce mois-ci', 'Received this month')} value={money(received, currency)} />
          {owed.amount > 0 ? (
            <Stat
              label={
                owed.isPartial ? tr('On te doit au moins', 'Owed to you, at least') : tr('On te doit', 'Owed to you')
              }
              value={money(owed.amount, currency)}
            />
          ) : (
            <Stat
              label={tr('Pas encore payé', 'Not paid yet')}
              value={duration(totalMinutes(unpaid))}
              note={unpaid.length > 0 ? workCount(unpaid) : undefined}
            />
          )}
        </div>
      </Feature>

      <OwedPanel />

      {schools.length > 0 && (
        <div className={schools.length > 1 ? 'grid items-start gap-5 lg:grid-cols-2' : undefined}>
          {schools.map((student) => (
            <PeriodPanel
              key={student.id}
              student={student}
              periods={periods.filter((period) => period.row.student_id === student.id)}
            />
          ))}
        </div>
      )}
      {canStart && (
        <Panel title={tr('Payé par période', 'Paid by period')}>
          <div className="grid justify-items-start gap-3 px-4 pt-1 pb-5 sm:px-5">
            <p className="max-w-prose text-ink-2">
              {tr(
                'Un établissement te paie après plusieurs semaines ? Crée une période, coche tes jours travaillés et ajoute les acomptes. Ce qui reste à recevoir est toujours affiché.',
                'Does an institution pay you after several weeks? Create a period, check the days you work and add the advances. What is left to receive always stays in sight.',
              )}
            </p>
            <Button icon={Plus} onClick={() => openDialog({ kind: 'period' })}>
              {tr('Nouvelle période', 'New period')}
            </Button>
          </div>
        </Panel>
      )}

      {earned.size > 0 && <Rates lessons={lessons} students={students} earned={earned} />}

      {months.length === 0 ? (
        <Panel className="pt-4">
          <Empty>
            {tr(
              "Rien de noté. Utilise « Séance ou travail », ou « Noter la séance » à côté d'un cours sur la page Aujourd'hui.",
              'Nothing logged. Use “Lesson or work”, or “Log lesson” next to a class on the Today page.',
            )}
          </Empty>
        </Panel>
      ) : (
        months.slice(0, limit).map(([key, rows]) => (
          <Panel
            key={key}
            title={capitalize(monthYear(`${key}-01`))}
            action={<span className="text-sm text-ink-2">{duration(totalMinutes(rows))}</span>}
          >
            <MonthRows rows={rows} students={students} earned={earned} checked={checked} />
          </Panel>
        ))
      )}
      {months.length > limit && (
        <Button look="quiet" className="justify-self-start" onClick={() => setLimit(limit + 6)}>
          {tr('Voir les mois précédents', 'Show previous months')}
        </Button>
      )}
    </div>
  );
}

/** Two lessons a day fill a month quickly: the older ones wait behind a button. */
const FIRST_ROWS = 12;

function MonthRows({
  rows,
  students,
  earned,
  checked,
}: {
  rows: LessonRow[];
  students: StudentRow[];
  earned: Map<string, number>;
  checked: Map<string, boolean>;
}) {
  const [isOpen, setOpen] = useState(false);
  const nameOf = (id: string): string =>
    students.find((student) => student.id === id)?.name ?? tr('Fiche supprimée', 'Record deleted');
  // The days checked in a period already have their table: one line sums them up, except those with a note.
  const isPlain = (lesson: LessonRow): boolean => !checked.has(lesson.id) || !!lesson.topic || !!lesson.next_step;
  const plain = rows.filter(isPlain);
  const sums = new Map<string, LessonRow[]>();
  for (const lesson of rows) {
    if (!isPlain(lesson)) sums.set(lesson.student_id, [...(sums.get(lesson.student_id) ?? []), lesson]);
  }
  const shown = isOpen || plain.length <= FIRST_ROWS + 2 ? plain : plain.slice(0, FIRST_ROWS);
  return (
    <>
      <ul className="pb-1">
        {[...sums].map(([id, own]) => (
          <Row
            key={id}
            title={nameOf(id)}
            meta={
              <>
                <span>
                  {count(
                    new Set(own.map((lesson) => lesson.date)).size,
                    tr('jour coché', 'day checked'),
                    tr('jours cochés', 'days checked'),
                  )}
                </span>
                <span>{workCount(own)}</span>
                <span>{duration(totalMinutes(own))}</span>
              </>
            }
          />
        ))}
        {shown.map((lesson) => (
          <LessonItem
            key={lesson.id}
            lesson={lesson}
            name={nameOf(lesson.student_id)}
            earned={earned.get(lesson.id)}
            isSettled={checked.get(lesson.id) ?? false}
          />
        ))}
      </ul>
      {shown.length < plain.length && (
        <Button look="quiet" small className="mx-2 mb-3 sm:mx-3" onClick={() => setOpen(true)}>
          {tr(`Voir les ${plain.length - shown.length} autres`, `Show the other ${plain.length - shown.length}`)}
        </Button>
      )}
    </>
  );
}

const totalMinutes = (lessons: LessonRow[]): number => lessons.reduce((total, lesson) => total + lesson.minutes, 0);

function LessonItem({
  lesson,
  name,
  earned,
  isSettled,
}: {
  lesson: LessonRow;
  name: string;
  earned: number | undefined;
  isSettled: boolean;
}) {
  const { currency } = useSettings();
  return (
    <Row
      title={name}
      onOpen={() => openDialog({ kind: 'lesson', row: lesson })}
      meta={
        <>
          {lesson.kind !== 'lesson' && <span className="text-ink">{WORK_KINDS[lesson.kind]}</span>}
          <span>{mediumDay(lesson.date)}</span>
          <span>{duration(lesson.minutes)}</span>
          {(lesson.subject || lesson.place) && <span>{[lesson.subject, lesson.place].filter(Boolean).join(', ')}</span>}
          {lesson.topic && (
            <span dir="auto" className="line-clamp-1">
              {lesson.topic}
            </span>
          )}
        </>
      }
      end={
        <>
          {earned !== undefined ? (
            <span title={tr('Part de la somme reçue, selon la durée', 'Share of the payment, by duration')}>
              {money(Math.round(earned), currency)}
            </span>
          ) : (
            !!lesson.amount && <span>{money(lesson.amount, currency)}</span>
          )}
          {lesson.paid_on ? (
            <button
              type="button"
              title={tr('Annuler ce paiement', 'Undo this payment')}
              className="rounded-md"
              onClick={() => {
                const freed = unpayLesson(lesson);
                toast(
                  tr(`Paiement annulé pour ${count(freed, 'séance')}`, `Payment undone for ${count(freed, 'lesson')}`),
                );
              }}
            >
              <Badge tone="good">{tr('Payée', 'Paid')}</Badge>
            </button>
          ) : isSettled ? (
            <Badge tone="good">{tr('Payée', 'Paid')}</Badge>
          ) : lesson.amount === 0 ? (
            <Badge>{tr('Offerte', 'Free')}</Badge>
          ) : (
            <Badge tone="warn">{tr('En attente', 'Waiting')}</Badge>
          )}
        </>
      }
    />
  );
}

const RATE_VIEWS = [
  { value: 'subject', label: tr('Matière', 'Subject') },
  { value: 'place', label: tr('Lieu', 'Place') },
  { value: 'student', label: tr('Élève', 'Student') },
  { value: 'kind', label: 'Type' },
] as const;

/** Prices are agreed case by case: this shows what an hour really brings, to decide the next one. */
function Rates({
  lessons,
  students,
  earned,
}: {
  lessons: LessonRow[];
  students: StudentRow[];
  earned: Map<string, number>;
}) {
  const { currency } = useSettings();
  const [view, setView] = useState<(typeof RATE_VIEWS)[number]['value']>('subject');
  // An exam does not say what a subject or a place is worth: those two views only compare lessons.
  const compared =
    view === 'subject' || view === 'place' ? lessons.filter((lesson) => lesson.kind === 'lesson') : lessons;
  const rates = hourlyRates(compared, earned, (lesson) => {
    if (view === 'student') return students.find((student) => student.id === lesson.student_id)?.name ?? '';
    return view === 'kind' ? WORK_KINDS[lesson.kind] : lesson[view];
  });
  const best = rates[0]?.perHour ?? 1;
  return (
    <Panel
      title={tr('Ce que rapporte une heure', 'What an hour earns')}
      action={
        <Tabs label={tr('Comparer par', 'Compare by')} value={view} onChange={setView} options={[...RATE_VIEWS]} />
      }
    >
      {rates.length === 0 ? (
        <Empty>
          {tr('Indique ', 'Add ')}
          {view === 'place' ? tr('le lieu', 'the place') : tr('la matière', 'the subject')}
          {tr(' de tes séances pour les comparer.', ' of your lessons to compare them.')}
        </Empty>
      ) : (
        <ul className="grid gap-3 px-4 sm:px-5 pt-2 pb-4">
          {rates.map((rate) => (
            <li key={rate.label}>
              <p className="flex flex-wrap justify-between gap-x-3">
                <span>
                  {rate.label}{' '}
                  <span className="text-sm text-ink-2">
                    {view === 'subject' || view === 'place'
                      ? count(rate.lessons, tr('séance', 'lesson'))
                      : tr(`${rate.lessons} fois`, `${rate.lessons} times`)}
                  </span>
                </span>
                <span className="font-medium">{money(Math.round(rate.perHour * 10) / 10, currency)}</span>
              </p>
              <span
                aria-hidden
                className="mt-1 block h-2 rounded-e-sm bg-(--chart-1)"
                style={{ width: `${(rate.perHour / best) * 100}%` }}
              />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Students({ students, onPeriod }: { students: StudentRow[]; onPeriod: () => void }) {
  const { currency } = useSettings();
  const lessons = useTable('lessons');
  const sorted = [...students].sort((a, b) => a.name.localeCompare(b.name));
  const groups = [
    { title: tr('Actifs', 'Active'), rows: sorted.filter((student) => student.active) },
    { title: tr('Anciens', 'Former'), rows: sorted.filter((student) => !student.active) },
  ].filter((group) => group.rows.length > 0);

  return (
    <div className="grid gap-5">
      {groups.map((group) => (
        <Panel key={group.title} title={group.title}>
          <ul className="pb-1">
            {group.rows.map((student) => {
              const own = lessons.filter((lesson) => lesson.student_id === student.id);
              const next = [...own].sort((a, b) => b.date.localeCompare(a.date))[0]?.next_step;
              const Icon = student.kind === 'institution' ? Landmark : GraduationCap;
              return (
                <Row
                  key={student.id}
                  lead={<IconTile icon={Icon} color="magenta" />}
                  title={student.name}
                  onOpen={() => openDialog({ kind: 'student', row: student })}
                  meta={
                    <>
                      <span>{STUDENT_KINDS[student.kind]}</span>
                      {(student.subject || student.level) && (
                        <span>{[student.subject, student.level].filter(Boolean).join(', ')}</span>
                      )}
                      {student.rate !== null && (
                        <span>
                          {money(student.rate, currency)}{' '}
                          {student.rate_unit === 'hour' ? tr("de l'heure", 'an hour') : tr('la séance', 'a lesson')}
                        </span>
                      )}
                      {next && (
                        <span className="text-ink">
                          {tr('Prochaine fois : ', 'Next time: ')}
                          {next}
                        </span>
                      )}
                    </>
                  }
                  end={
                    <>
                      <span className="text-sm text-ink-2 max-sm:hidden">{workCount(own)}</span>
                      {student.active &&
                        (student.kind === 'institution' ? (
                          <Button
                            small
                            onClick={() => openDialog({ kind: 'period', studentId: student.id, onSaved: onPeriod })}
                          >
                            {tr('Nouvelle période', 'New period')}
                          </Button>
                        ) : (
                          <Button
                            small
                            onClick={() => openDialog({ kind: 'lesson', draft: { student_id: student.id } })}
                          >
                            {tr('Séance faite', 'Lesson done')}
                          </Button>
                        ))}
                    </>
                  }
                />
              );
            })}
          </ul>
        </Panel>
      ))}
    </div>
  );
}
