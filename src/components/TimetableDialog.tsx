import { ClipboardPaste, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useTable } from '@/data/hooks';
import type { Day } from '@/data/schema';
import { store } from '@/data/store';
import { addDays, today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { count } from '@/lib/text';
import { buildTimetable, parseTimetable, WEEKDAY_NAMES, type Course } from '@/lib/timetable';
import { Dialog } from './Dialog';
import { DomainChoice, Field, GroupField, Switch } from './fields';
import { toast } from './toast';
import { Button, IconButton } from './ui';

type Line = Course & { id: string };

const blank = (previous?: Line): Line => ({
  id: crypto.randomUUID(),
  day: previous?.day ?? 1,
  start: previous?.end ?? '08:30',
  end: '',
  title: '',
  location: '',
  weeks: 'all',
});

/** The fixed courses of a term, typed once. */
export function TimetableDialog({ onClose }: { onClose: () => void }) {
  const students = useTable('students').filter((student) => student.active);
  const [lines, setLines] = useState<Line[]>(() => [blank()]);
  const [from, setFrom] = useState<Day>(today());
  const [to, setTo] = useState<Day>(addDays(today(), 7 * 15));
  const [pause, setPause] = useState<{ from: Day; to: Day }>({ from: '', to: '' });
  const [skipHolidays, setSkipHolidays] = useState(true);
  const [domain, setDomain] = useState('university');
  const [studentId, setStudentId] = useState('');
  const [pasted, setPasted] = useState('');

  const change = (id: string, patch: Partial<Course>): void =>
    setLines((before) => before.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  const isEmpty = (line: Line): boolean => !line.title.trim() && !line.end;
  const used = lines.filter((line) => !isEmpty(line));
  const wrong = used.filter((line) => !line.title.trim() || !line.start || !line.end || line.end <= line.start);
  const datesAreRight =
    from !== '' && to >= from && Boolean(pause.from) === Boolean(pause.to) && pause.to >= pause.from;
  const isReady = used.length > 0 && wrong.length === 0 && datesAreRight;
  const found = parseTimetable(pasted);

  return (
    <Dialog
      title={tr('Semaine type', 'Weekly timetable')}
      wide
      unsaved={used.length > 0}
      onClose={onClose}
      onSubmit={() => {
        if (!isReady) return;
        const events = buildTimetable(used, {
          from,
          to,
          breakFrom: pause.from || null,
          breakTo: pause.to || null,
          skipHolidays,
          domain,
          student_id: studentId || null,
        });
        const created = store.createMany('events', events);
        toast(
          tr(
            `${count(created.length, 'cours ajouté', 'cours ajoutés')} au planning`,
            `${count(created.length, 'class', 'classes')} added to the planner`,
          ),
          () =>
            store.removeMany(
              'events',
              created.map((event) => event.id),
            ),
        );
        onClose();
      }}
      footer={
        <>
          <p className="me-auto text-sm text-ink-2" role="status">
            {wrong.length > 0
              ? tr(
                  "Chaque cours a besoin d'un nom, d'un début et d'une fin.",
                  'Every class needs a name, a start and an end.',
                )
              : !datesAreRight
                ? tr(
                    'Vérifie les dates du semestre et des vacances.',
                    'Check the dates of the semester and the holidays.',
                  )
                : ''}
          </p>
          <Button look="primary" type="submit" disabled={!isReady}>
            {tr('Ajouter au planning', 'Add to the planner')}
          </Button>
        </>
      }
    >
      <div className="grid gap-5">
        <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
          <DateField label={tr('Premier jour', 'First day')} value={from} onChange={setFrom} />
          <DateField label={tr('Dernier jour', 'Last day')} value={to} onChange={setTo} />
          <DateField
            label={tr('Vacances du', 'Holidays from')}
            value={pause.from}
            onChange={(day) => setPause({ ...pause, from: day })}
          />
          <DateField label={tr('au', 'to')} value={pause.to} onChange={(day) => setPause({ ...pause, to: day })} />
        </div>

        <GroupField label={tr('Domaine', 'Area')}>
          <DomainChoice value={domain} onChange={setDomain} />
        </GroupField>

        {students.length > 0 && (
          <Field
            label={tr('Établissement ou élève', 'Institution or student')}
            hint={tr(
              'Pour noter chaque séance faite et suivre les paiements',
              'To log each lesson and keep track of payments',
            )}
            className="max-w-md"
          >
            {(control) => (
              <select
                {...control}
                className="field"
                value={studentId}
                onChange={(event) => setStudentId(event.target.value)}
              >
                <option value="">{tr('Aucun', 'None')}</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        )}

        <div role="group" aria-label={tr('Cours de la semaine', 'Classes of the week')}>
          <p className="mb-2 text-sm font-medium text-ink-2">{tr('Cours de la semaine', 'Classes of the week')}</p>
          <ul className="grid gap-3">
            {lines.map((line, index) => (
              <CourseLine
                key={line.id}
                line={line}
                name={tr(`cours ${index + 1}`, `class ${index + 1}`)}
                onChange={(patch) => change(line.id, patch)}
                onRemove={() => setLines(lines.length > 1 ? lines.filter((other) => other.id !== line.id) : [blank()])}
              />
            ))}
          </ul>
          <Button small icon={Plus} className="mt-3" onClick={() => setLines([...lines, blank(lines.at(-1))])}>
            {tr('Ajouter un cours', 'Add a class')}
          </Button>
        </div>

        <details>
          <summary className="w-fit rounded font-medium text-accent">
            {tr("Coller le texte d'un PDF ou d'un message", 'Paste the text of a PDF or a message')}
          </summary>
          <div className="mt-3 grid gap-3">
            <Field
              label={tr('Un cours par ligne', 'One class per line')}
              hint={tr(
                'Exemple : Mardi 8h30-10h TD Algorithmique salle B12',
                'Example: Tuesday 8:30-10:00 Algorithms lab room B12',
              )}
            >
              {(control) => (
                <textarea
                  {...control}
                  rows={5}
                  dir="auto"
                  className="field"
                  value={pasted}
                  onChange={(event) => setPasted(event.target.value)}
                />
              )}
            </Field>
            <Button
              small
              icon={ClipboardPaste}
              className="justify-self-start"
              disabled={found.length === 0}
              onClick={() => {
                setLines([...used, ...found.map((course) => ({ ...course, id: crypto.randomUUID() }))]);
                setPasted('');
              }}
            >
              {found.length > 0
                ? tr(
                    `Ajouter ${count(found.length, 'cours reconnu', 'cours reconnus')}`,
                    `Add ${count(found.length, 'class found', 'classes found')}`,
                  )
                : tr('Aucun cours reconnu', 'No class found')}
            </Button>
          </div>
        </details>

        <Switch
          label={tr('Pas de cours les jours fériés à date fixe', 'No classes on public holidays with a fixed date')}
          checked={skipHolidays}
          onChange={setSkipHolidays}
        />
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

function CourseLine({
  line,
  name,
  onChange,
  onRemove,
}: {
  line: Line;
  name: string;
  onChange: (patch: Partial<Course>) => void;
  onRemove: () => void;
}) {
  return (
    <li className="grid grid-cols-2 gap-2 rounded-lg bg-sunken p-2 sm:grid-cols-[7.5rem_7rem_7rem_minmax(0,1fr)]">
      <select
        aria-label={tr(`Jour du ${name}`, `Day of ${name}`)}
        className="field"
        value={line.day}
        onChange={(event) => onChange({ day: Number(event.target.value) })}
      >
        {WEEKDAY_NAMES.map((day, i) => (
          <option key={day} value={i + 1}>
            {day}
          </option>
        ))}
      </select>
      <select
        aria-label={tr(`Rythme du ${name}`, `Rhythm of ${name}`)}
        className="field sm:order-last"
        value={line.weeks}
        onChange={(event) => onChange({ weeks: event.target.value as Course['weeks'] })}
      >
        <option value="all">{tr('Chaque semaine', 'Every week')}</option>
        <option value="A">{tr('1 sur 2, dès la 1re semaine', 'Every other week, from week 1')}</option>
        <option value="B">{tr('1 sur 2, dès la 2e semaine', 'Every other week, from week 2')}</option>
      </select>
      <input
        aria-label={tr(`Début du ${name}`, `Start of ${name}`)}
        type="time"
        className="field"
        value={line.start}
        onChange={(event) => onChange({ start: event.target.value })}
      />
      <input
        aria-label={tr(`Fin du ${name}`, `End of ${name}`)}
        type="time"
        className="field"
        value={line.end}
        onChange={(event) => onChange({ end: event.target.value })}
      />
      <input
        aria-label={tr(`Nom du ${name}`, `Name of ${name}`)}
        dir="auto"
        className="field max-sm:col-span-2"
        placeholder={tr('TD Algorithmique', 'Algorithms lab')}
        autoComplete="off"
        value={line.title}
        onChange={(event) => onChange({ title: event.target.value })}
      />
      <div className="col-span-2 flex gap-2 sm:col-span-3">
        <input
          aria-label={tr(`Salle du ${name}`, `Room of ${name}`)}
          dir="auto"
          className="field min-w-0 flex-1"
          placeholder={tr('Salle', 'Room')}
          autoComplete="off"
          value={line.location}
          onChange={(event) => onChange({ location: event.target.value })}
        />
        <IconButton icon={X} label={tr(`Retirer le ${name}`, `Remove ${name}`)} onClick={onRemove} />
      </div>
    </li>
  );
}
