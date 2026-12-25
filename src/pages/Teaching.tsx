import { GraduationCap, HandCoins, Landmark, Plus, UserPlus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { toast } from '@/components/toast';
import { Badge, Button, Empty, Feature, IconTile, PageHeader, Panel, Row, Stat, Tabs } from '@/components/ui';
import { unpayLesson } from '@/data/actions';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { LessonRow, StudentRow } from '@/data/schema';
import { capitalize, duration, mediumDay, monthOf, monthYear } from '@/lib/dates';
import { earnedByLesson, hourlyRates } from '@/lib/earnings';
import { tr } from '@/lib/i18n';
import { isUnpaid, STUDENT_KINDS } from '@/lib/labels';
import { count, money } from '@/lib/text';
import { useTab } from '@/lib/useTab';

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
              {tr('Séance faite', 'Lesson done')}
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
          {tab === 'seances' ? <Lessons students={students} /> : <Students students={students} />}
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
  const [limit, setLimit] = useState(3);

  const { month, received, unpaid, months, earned } = useMemo(() => {
    const byMonth = new Map<string, LessonRow[]>();
    const waiting = new Map<string, LessonRow[]>();
    for (const lesson of [...lessons].sort((a, b) => b.date.localeCompare(a.date))) {
      const key = monthOf(lesson.date);
      byMonth.set(key, [...(byMonth.get(key) ?? []), lesson]);
      if (isUnpaid(lesson)) waiting.set(lesson.student_id, [...(waiting.get(lesson.student_id) ?? []), lesson]);
    }
    return {
      month: byMonth.get(monthOf(today)) ?? [],
      received: transactions
        .filter((row) => row.student_id && monthOf(row.date) === monthOf(today))
        .reduce((total, row) => total + row.amount, 0),
      unpaid: [...waiting]
        .map(([id, rows]) => ({ student: students.find((student) => student.id === id), rows }))
        .sort((a, b) => b.rows.length - a.rows.length),
      months: [...byMonth],
      earned: earnedByLesson(lessons, transactions),
    };
  }, [lessons, students, transactions, today]);

  const unpaidRows = unpaid.flatMap((item) => item.rows);

  return (
    <div className="grid gap-5">
      <Feature>
        <div className="flex flex-wrap gap-x-14 gap-y-4 p-5 sm:p-6">
          <Stat
            label={tr('Séances ce mois-ci', 'Lessons this month')}
            value={String(month.length)}
            note={month.length > 0 ? duration(totalMinutes(month)) : undefined}
          />
          <Stat label={tr('Reçu ce mois-ci', 'Received this month')} value={money(received, currency)} />
          <Stat
            label={tr('Pas encore payées', 'Not paid yet')}
            value={String(unpaidRows.length)}
            note={unpaidRows.length > 0 ? duration(totalMinutes(unpaidRows)) : undefined}
          />
        </div>
      </Feature>

      {unpaid.length > 0 && (
        <Panel title={tr('En attente de paiement', 'Waiting for payment')}>
          <ul className="pb-1">
            {unpaid.map(({ student, rows }) => (
              <Row
                key={rows[0]!.id}
                title={student?.name ?? tr('Fiche supprimée', 'Record deleted')}
                meta={
                  <>
                    <span>
                      {count(rows.length, tr('séance', 'lesson'))}, {duration(totalMinutes(rows))}
                    </span>
                    <span>
                      {tr('depuis le ', 'since ')}
                      {mediumDay(rows.at(-1)!.date)}
                    </span>
                  </>
                }
                end={
                  <>
                    {rows.every((lesson) => lesson.amount !== null) && (
                      <span className="font-semibold">
                        {money(
                          rows.reduce((total, lesson) => total + (lesson.amount ?? 0), 0),
                          currency,
                        )}
                      </span>
                    )}
                    {student && (
                      <Button small onClick={() => openDialog({ kind: 'collect', student })}>
                        {tr('Somme reçue', 'Payment received')}
                      </Button>
                    )}
                  </>
                }
              />
            ))}
          </ul>
        </Panel>
      )}

      {earned.size > 0 && <Rates lessons={lessons} students={students} earned={earned} />}

      {months.length === 0 ? (
        <Panel className="pt-4">
          <Empty>
            {tr(
              "Aucune séance notée. Utilise « Séance faite », ou « Noter la séance » à côté d'un cours sur la page Aujourd'hui.",
              'No lesson logged. Use “Lesson done”, or “Log lesson” next to a class on the Today page.',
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
            <ul className="pb-1">
              {rows.map((lesson) => (
                <LessonItem
                  key={lesson.id}
                  lesson={lesson}
                  name={
                    students.find((student) => student.id === lesson.student_id)?.name ??
                    tr('Fiche supprimée', 'Record deleted')
                  }
                  earned={earned.get(lesson.id)}
                />
              ))}
            </ul>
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

const totalMinutes = (lessons: LessonRow[]): number => lessons.reduce((total, lesson) => total + lesson.minutes, 0);

function LessonItem({ lesson, name, earned }: { lesson: LessonRow; name: string; earned: number | undefined }) {
  const { currency } = useSettings();
  return (
    <Row
      title={name}
      onOpen={() => openDialog({ kind: 'lesson', row: lesson })}
      meta={
        <>
          <span>{mediumDay(lesson.date)}</span>
          <span>{duration(lesson.minutes)}</span>
          {(lesson.subject || lesson.place) && <span>{[lesson.subject, lesson.place].filter(Boolean).join(', ')}</span>}
          {lesson.topic && <span className="line-clamp-1">{lesson.topic}</span>}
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
  const rates = hourlyRates(lessons, earned, (lesson) =>
    view === 'student' ? (students.find((student) => student.id === lesson.student_id)?.name ?? '') : lesson[view],
  );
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
                  {rate.label} <span className="text-sm text-ink-2">{count(rate.lessons, tr('séance', 'lesson'))}</span>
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

function Students({ students }: { students: StudentRow[] }) {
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
                      <span className="text-sm text-ink-2 max-sm:hidden">
                        {count(own.length, tr('séance', 'lesson'))}
                      </span>
                      {student.active && (
                        <Button small onClick={() => openDialog({ kind: 'lesson', draft: { student_id: student.id } })}>
                          {tr('Séance faite', 'Lesson done')}
                        </Button>
                      )}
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
