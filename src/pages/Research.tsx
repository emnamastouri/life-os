import { FileUp, Plus } from 'lucide-react';
import { openDialog } from '@/components/dialogs';
import { Button, PageHeader, Tabs } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useTab } from '@/lib/useTab';
import { Experiments } from './research/Experiments';
import { Literature } from './research/Literature';
import { Meetings } from './research/Meetings';
import { Milestones } from './research/Milestones';
import { Papers } from './research/Papers';
import { Submissions } from './research/Submissions';
import { Week } from './research/Week';
import { Writing } from './research/Writing';

const TABS = [
  'semaine',
  'soumissions',
  'etapes',
  'lectures',
  'litterature',
  'redaction',
  'experiences',
  'reunions',
] as const;
type Tab = (typeof TABS)[number];

const LABELS: Record<Tab, string> = {
  semaine: tr('Semaine', 'Week'),
  soumissions: tr('Soumissions', 'Submissions'),
  etapes: tr('Étapes', 'Milestones'),
  lectures: tr('Lectures', 'Reading'),
  litterature: tr('Revue de littérature', 'Literature review'),
  redaction: tr('Rédaction', 'Writing'),
  experiences: tr('Expériences', 'Experiments'),
  reunions: tr('Réunions', 'Meetings'),
};

export function Research() {
  const [tab, setTab] = useTab(TABS, 'semaine');
  return (
    <>
      <PageHeader title={tr('Recherche', 'Research')}>
        <Actions tab={tab} />
      </PageHeader>
      <div className="mb-4">
        <Tabs
          label={tr('Rubrique', 'Section')}
          value={tab}
          onChange={setTab}
          options={TABS.map((value) => ({ value, label: LABELS[value] }))}
        />
      </div>
      {tab === 'semaine' && <Week />}
      {tab === 'soumissions' && <Submissions />}
      {tab === 'etapes' && <Milestones />}
      {tab === 'lectures' && <Papers />}
      {tab === 'litterature' && <Literature />}
      {tab === 'redaction' && <Writing />}
      {tab === 'experiences' && <Experiments />}
      {tab === 'reunions' && <Meetings />}
    </>
  );
}

function Actions({ tab }: { tab: Tab }) {
  const add = (label: string, onClick: () => void) => (
    <Button look="primary" icon={Plus} onClick={onClick}>
      {label}
    </Button>
  );
  switch (tab) {
    case 'semaine':
      return (
        <Button icon={Plus} onClick={() => openDialog({ kind: 'session' })}>
          {tr('Ajouter du temps', 'Add time')}
        </Button>
      );
    case 'soumissions':
      return add(tr('Soumission', 'Submission'), () =>
        openDialog({ kind: 'milestone', draft: { kind: 'submission', status: 'submitted' } }),
      );
    case 'etapes':
      return add(tr('Nouvelle étape', 'New milestone'), () => openDialog({ kind: 'milestone' }));
    case 'lectures':
      return (
        <>
          <Button icon={FileUp} onClick={() => openDialog({ kind: 'bibtex' })}>
            {tr('Importer BibTeX', 'Import BibTeX')}
          </Button>
          {add(tr('Lecture', 'Reading'), () => openDialog({ kind: 'paper' }))}
        </>
      );
    case 'litterature':
      return (
        <Button look="primary" icon={FileUp} onClick={() => openDialog({ kind: 'bibtex', review: true })}>
          {tr('Importer BibTeX', 'Import BibTeX')}
        </Button>
      );
    case 'redaction':
      return add('Section', () => openDialog({ kind: 'section' }));
    case 'experiences':
      return add(tr('Expérience', 'Experiment'), () => openDialog({ kind: 'experiment' }));
    case 'reunions':
      return add(tr('Réunion', 'Meeting'), () => openDialog({ kind: 'meeting' }));
  }
}
