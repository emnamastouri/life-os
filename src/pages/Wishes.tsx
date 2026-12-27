import { CalendarCheck, ExternalLink, PiggyBank, Plus, RotateCcw, Sparkles } from 'lucide-react';
import { useRef, useState } from 'react';
import { openDialog } from '@/components/dialogs';
import { toast } from '@/components/toast';
import {
  Badge,
  Button,
  CheckCircle,
  Empty,
  IconButton,
  PageHeader,
  Panel,
  PriorityMark,
  Row,
  Tabs,
} from '@/components/ui';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { WishRow } from '@/data/schema';
import { store } from '@/data/store';
import { fullDay, relativeDay } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { WISH_KINDS } from '@/lib/labels';
import { petals } from '@/lib/motion';
import { savedByGoal } from '@/lib/savings';
import { money, safeUrl } from '@/lib/text';

type Filter = 'all' | WishRow['kind'];

export function Wishes() {
  const wishes = useTable('wishes');
  const { currency } = useSettings();
  const [filter, setFilter] = useState<Filter>('all');
  const open = wishes
    .filter((wish) => wish.status === 'open')
    .sort(
      (a, b) => (a.priority || 4) - (b.priority || 4) || (a.target_date ?? '9').localeCompare(b.target_date ?? '9'),
    );
  const done = wishes
    .filter((wish) => wish.status === 'done')
    .sort((a, b) => (b.done_on ?? '').localeCompare(a.done_on ?? ''));
  const shown = open.filter((wish) => filter === 'all' || wish.kind === filter);
  const cost = shown.reduce((sum, wish) => sum + (wish.price ?? 0), 0);

  return (
    <>
      <PageHeader title={tr('Envies', 'Wishlist')}>
        <Button
          look="primary"
          icon={Plus}
          onClick={() => openDialog({ kind: 'wish', draft: filter === 'all' ? {} : { kind: filter } })}
        >
          {tr('Nouvelle envie', 'New wish')}
        </Button>
      </PageHeader>
      {wishes.length === 0 ? (
        <Panel className="pt-4">
          <Empty icon={Sparkles}>
            {tr(
              "Garde ici ce que tu veux acheter, faire un jour ou atteindre. Le prix et la priorité t'aident à choisir le bon moment.",
              'Keep what you want to buy, do one day or achieve. The price and the priority help you choose the right moment.',
            )}
          </Empty>
        </Panel>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <Tabs
              label="Type"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: tr('Tout', 'All'), count: open.length },
                {
                  value: 'buy',
                  label: tr('À acheter', 'To buy'),
                  count: open.filter((wish) => wish.kind === 'buy').length,
                },
                { value: 'do', label: tr('À faire', 'To do'), count: open.filter((wish) => wish.kind === 'do').length },
                {
                  value: 'goal',
                  label: tr('Objectifs', 'Goals'),
                  count: open.filter((wish) => wish.kind === 'goal').length,
                },
              ]}
            />
            {cost > 0 && (
              <p className="text-sm text-ink-2">
                {tr('Total estimé : ', 'Estimated total: ')}
                {money(cost, currency)}
              </p>
            )}
          </div>
          <Panel className={shown.length === 0 ? 'mb-5 pt-4' : 'mb-5'}>
            {shown.length === 0 ? (
              <Empty>{tr('Rien dans cette liste.', 'Nothing in this list.')}</Empty>
            ) : (
              <ul className="pb-1">
                {shown.map((wish) => (
                  <WishItem key={wish.id} wish={wish} />
                ))}
              </ul>
            )}
          </Panel>
          {done.length > 0 && (
            <Panel title={tr('Réalisées', 'Done')}>
              <ul className="pb-1">
                {done.map((wish) => (
                  <Row
                    key={wish.id}
                    title={wish.title}
                    onOpen={() => openDialog({ kind: 'wish', row: wish })}
                    meta={wish.done_on && <span>{fullDay(wish.done_on)}</span>}
                    end={
                      <IconButton
                        icon={RotateCcw}
                        label={tr(`Remettre dans la liste : ${wish.title}`, `Back to the list: ${wish.title}`)}
                        onClick={() => store.update('wishes', wish.id, { status: 'open', done_on: null })}
                      />
                    }
                  />
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
    </>
  );
}

function WishItem({ wish }: { wish: WishRow }) {
  const { today } = useNow();
  const { currency } = useSettings();
  const link = safeUrl(wish.url);
  const tick = useRef<HTMLButtonElement>(null);
  const goal = useTable('savings_goals').find((item) => item.wish_id === wish.id && item.status === 'open');
  const saved = savedByGoal(useTable('savings_moves')).get(goal?.id ?? '') ?? 0;

  const complete = (): void => {
    // The savings pay for it: that window records the expense and closes the wish.
    if (goal) return openDialog({ kind: 'spend', goal });
    petals(tick.current, 22);
    store.update('wishes', wish.id, { status: 'done', done_on: today });
    toast(wish.kind === 'buy' ? tr('Acheté', 'Bought') : tr('Réalisé', 'Done'), () =>
      store.update('wishes', wish.id, { status: 'open', done_on: null }),
    );
    // A purchase is also an expense: the form is ready, it only needs a confirmation.
    if (wish.kind === 'buy' && wish.price) {
      openDialog({ kind: 'transaction', draft: { amount: wish.price, label: wish.title, category: 'leisure' } });
    }
  };

  return (
    <Row
      lead={
        <CheckCircle
          ref={tick}
          checked={false}
          onChange={complete}
          label={`${wish.kind === 'buy' ? tr('Acheté', 'Bought') : tr('Réalisé', 'Done')} : ${wish.title}`}
        />
      }
      title={wish.title}
      onOpen={() => openDialog({ kind: 'wish', row: wish })}
      meta={
        <>
          <span>{WISH_KINDS[wish.kind]}</span>
          {wish.price !== null && <span className="font-medium text-ink">{money(wish.price, currency)}</span>}
          {goal && (
            <span className="text-good">
              {money(saved, currency)}
              {tr(' de côté', ' set aside')}
            </span>
          )}
          {wish.target_date && (
            <span>
              {tr('Pour ', 'By ')}
              {relativeDay(wish.target_date, today)}
            </span>
          )}
          {wish.notes && (
            <span dir="auto" className="line-clamp-1">
              {wish.notes}
            </span>
          )}
        </>
      }
      end={
        <>
          {wish.target_date && wish.target_date < today ? (
            <Badge>{tr('Date passée', 'Date passed')}</Badge>
          ) : (
            <PriorityMark value={wish.priority} />
          )}
          {link && (
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              aria-label={tr(`Ouvrir le lien de ${wish.title}`, `Open the link of ${wish.title}`)}
              title={tr('Ouvrir le lien', 'Open the link')}
              className="flex size-9 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-sunken hover:text-ink"
            >
              <ExternalLink aria-hidden size={17} />
            </a>
          )}
          {wish.kind !== 'goal' && (
            <IconButton
              icon={PiggyBank}
              label={tr(
                `${goal ? 'Mettre de côté' : 'Épargner'} pour : ${wish.title}`,
                `${goal ? 'Set aside' : 'Save'} for: ${wish.title}`,
              )}
              onClick={() =>
                openDialog(
                  goal
                    ? { kind: 'save', goal, direction: 'in' }
                    : {
                        kind: 'goal',
                        draft: {
                          wish_id: wish.id,
                          title: wish.title,
                          target: wish.price,
                          target_date: wish.target_date,
                        },
                      },
                )
              }
            />
          )}
          {wish.kind !== 'buy' && (
            <IconButton
              icon={CalendarCheck}
              label={tr(`Planifier une première étape : ${wish.title}`, `Plan a first step: ${wish.title}`)}
              onClick={() => openDialog({ kind: 'task', draft: { title: wish.title, domain: 'personal' } })}
            />
          )}
        </>
      }
    />
  );
}
