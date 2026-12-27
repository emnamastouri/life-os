import { Clapperboard, Dices, Plus, Tv } from 'lucide-react';
import { useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { Stars } from '@/components/fields';
import { toast } from '@/components/toast';
import { Button, Empty, IconTile, PageHeader, Panel, Row, Tabs } from '@/components/ui';
import { useNow, useTable } from '@/data/hooks';
import type { MediaRow } from '@/data/schema';
import { store } from '@/data/store';
import { own } from '@/lib/arabic';
import { fullDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { matches } from '@/lib/text';
import { useTab } from '@/lib/useTab';

const TABS = ['a-regarder', 'en-cours', 'vus'] as const;
const STATUS = { 'a-regarder': 'to_watch', 'en-cours': 'watching', vus: 'watched' } as const;

export function Media() {
  const media = useTable('media');
  const { today } = useNow();
  const [tab, setTab] = useTab(TABS, 'a-regarder');
  const [query, setQuery] = useState('');
  const counts = (key: (typeof TABS)[number]): number => media.filter((item) => item.status === STATUS[key]).length;

  const shown = media
    .filter((item) => item.status === STATUS[tab])
    .filter((item) => !query.trim() || matches(query, item.title, item.genre, item.platform, item.comment))
    .sort((a, b) =>
      tab === 'vus' ? (b.watched_on ?? '').localeCompare(a.watched_on ?? '') : b.created_at.localeCompare(a.created_at),
    );

  const pickOne = (): void => {
    const choice = shown[Math.floor(Math.random() * shown.length)];
    if (choice) toast(tr(`Ce soir : ${own(choice.title)}`, `Tonight: ${own(choice.title)}`));
  };

  return (
    <>
      <PageHeader title={tr('Films et séries', 'Movies & shows')}>
        {tab === 'a-regarder' && shown.length > 1 && (
          <Button icon={Dices} onClick={pickOne}>
            {tr('Au hasard', 'Surprise me')}
          </Button>
        )}
        <Button
          look="primary"
          icon={Plus}
          onClick={() =>
            openDialog({
              kind: 'media',
              draft: { status: STATUS[tab], watched_on: tab === 'vus' ? today : null },
            })
          }
        >
          {tr('Ajouter', 'Add')}
        </Button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Tabs
          label={tr('Liste affichée', 'List shown')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'a-regarder', label: tr('À regarder', 'To watch'), count: counts('a-regarder') },
            { value: 'en-cours', label: tr('En cours', 'In progress'), count: counts('en-cours') },
            { value: 'vus', label: tr('Vus', 'Watched'), count: counts('vus') },
          ]}
        />
        {media.length > 5 && (
          <input
            type="search"
            aria-label={tr('Chercher un titre', 'Search a title')}
            dir="auto"
            className="field max-w-72 flex-1"
            placeholder={tr('Titre, genre, plateforme', 'Title, genre, platform')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        )}
      </div>
      <Panel className={shown.length === 0 ? 'pt-4' : ''}>
        {shown.length === 0 ? (
          <Empty>
            {query.trim()
              ? tr('Aucun titre ne correspond.', 'No matching title.')
              : {
                  'a-regarder': tr(
                    "Ajoute les films et séries qu'on te conseille, pour les retrouver le soir venu.",
                    'Add the movies and shows people recommend, to find them when the evening comes.',
                  ),
                  'en-cours': tr('Aucune série en cours.', 'No show in progress.'),
                  vus: tr(
                    'Les titres vus gardent ta note, la date et ton commentaire.',
                    'Titles you have watched keep your rating, the date and your comment.',
                  ),
                }[tab]}
          </Empty>
        ) : (
          <ul className="pb-1">
            {shown.map((item) => (
              <MediaItem key={item.id} item={item} today={today} />
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}

function MediaItem({ item, today }: { item: MediaRow; today: string }) {
  const Icon = item.kind === 'series' ? Tv : Clapperboard;
  const markWatched = (): void => openDialog({ kind: 'media', row: { ...item, status: 'watched', watched_on: today } });
  const progress = [
    item.season !== null && tr(`Saison ${item.season}`, `Season ${item.season}`),
    item.episode !== null && tr(`épisode ${item.episode}`, `episode ${item.episode}`),
  ].filter(Boolean);

  return (
    <Row
      lead={<IconTile icon={Icon} color={item.kind === 'series' ? 'aqua' : 'magenta'} />}
      title={item.title}
      onOpen={() => openDialog({ kind: 'media', row: item })}
      meta={
        <>
          <span>{item.kind === 'series' ? tr('Série', 'Show') : tr('Film', 'Movie')}</span>
          {item.status === 'watching' && progress.length > 0 && (
            <span className="font-medium text-ink">{progress.join(', ')}</span>
          )}
          {item.genre && <span>{item.genre}</span>}
          {item.platform && item.status !== 'watched' && <span>{item.platform}</span>}
          {item.watched_on && (
            <span>
              {tr('Vu le ', 'Watched on ')}
              {fullDay(item.watched_on)}
            </span>
          )}
          {item.comment && (
            <span dir="auto" className="line-clamp-1">
              {item.comment}
            </span>
          )}
        </>
      }
      end={
        item.status === 'watched' ? (
          <Stars value={item.rating} />
        ) : (
          <>
            {item.kind === 'series' && item.status === 'to_watch' && (
              <Button
                small
                onClick={() =>
                  store.update('media', item.id, {
                    status: 'watching',
                    season: item.season ?? 1,
                    episode: item.episode ?? 0,
                  })
                }
              >
                {tr('Commencer', 'Start')}
              </Button>
            )}
            {item.status === 'watching' && item.kind === 'series' && (
              <Button
                small
                aria-label={tr(`Un épisode de plus : ${item.title}`, `One more episode: ${item.title}`)}
                onClick={() => store.update('media', item.id, { episode: (item.episode ?? 0) + 1 })}
              >
                {tr('+1 épisode', '+1 episode')}
              </Button>
            )}
            <Button small look="quiet" onClick={markWatched}>
              {tr('Vu', 'Watched')}
            </Button>
          </>
        )
      }
    />
  );
}
