import { PageHeader, Tabs } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useTab } from '@/lib/useTab';
import { CycleTab } from './health/CycleTab';
import { WeightTab } from './health/WeightTab';

const TABS = ['poids', 'regles'] as const;

export function Health() {
  const [tab, setTab] = useTab(TABS, 'poids');
  return (
    <>
      <PageHeader title={tr('Santé', 'Health')} />
      <div className="mb-4">
        <Tabs
          label={tr('Partie', 'Section')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'poids', label: tr('Poids', 'Weight') },
            { value: 'regles', label: tr('Règles', 'Period') },
          ]}
        />
      </div>
      {tab === 'poids' ? <WeightTab /> : <CycleTab />}
    </>
  );
}
