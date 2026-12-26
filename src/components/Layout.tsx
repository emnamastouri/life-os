import {
  BookOpenText,
  CalendarDays,
  Clapperboard,
  Ellipsis,
  GraduationCap,
  HeartPulse,
  ListTodo,
  NotebookPen,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Telescope,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { isArchiveLate } from '@/data/archive';
import { useNow, useSession, useTable } from '@/data/hooks';
import { daysBetween } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { useMarker, usePresence } from '@/lib/motion';
import { openDialog } from './dialogs';
import { LocalDataBanner } from './LocalData';
import { SyncStatus } from './SyncStatus';
import { TimerBar } from './TimerBar';
import { Button, cx, Studs } from './ui';

interface Page {
  to: string;
  label: string;
  icon: LucideIcon;
}

const MAIN: Page[] = [
  { to: '/', label: tr("Aujourd'hui", 'Today'), icon: Sun },
  { to: '/planning', label: tr('Planning', 'Planner'), icon: CalendarDays },
  { to: '/taches', label: tr('Tâches', 'Tasks'), icon: ListTodo },
];
const WORK: Page[] = [
  { to: '/recherche', label: tr('Recherche', 'Research'), icon: BookOpenText },
  { to: '/enseignement', label: tr('Enseignement', 'Teaching'), icon: GraduationCap },
  { to: '/budget', label: 'Budget', icon: Wallet },
];
const LIFE: Page[] = [
  { to: '/sante', label: tr('Santé', 'Health'), icon: HeartPulse },
  { to: '/vision', label: 'Vision', icon: Telescope },
  { to: '/envies', label: tr('Envies', 'Wishlist'), icon: Sparkles },
  { to: '/films', label: tr('Films et séries', 'Movies & shows'), icon: Clapperboard },
];
const REST: Page[] = [
  { to: '/revue', label: tr('Revue de semaine', 'Weekly review'), icon: NotebookPen },
  { to: '/reglages', label: tr('Réglages', 'Settings'), icon: Settings },
];

/** What waits for a decision, shown next to the menu entries and on the icon of the installed app. */
function useCounts(): Record<string, number> {
  const { today } = useNow();
  const inbox = useTable('tasks').filter((task) => task.status === 'inbox').length;
  const bills = useTable('bills').filter(
    (bill) => bill.status === 'pending' && daysBetween(today, bill.due_date) <= 3,
  ).length;
  useEffect(() => {
    const work = bills > 0 ? navigator.setAppBadge?.(bills) : navigator.clearAppBadge?.();
    work?.catch(() => undefined);
  }, [bills]);
  const { archive } = useSession();
  return { '/taches': inbox, '/budget': bills, '/reglages': archive && isArchiveLate(archive) ? 1 : 0 };
}

function MenuLink({ page, count = 0, onClick }: { page: Page; count?: number; onClick?: () => void }) {
  return (
    <NavLink
      to={page.to}
      end={page.to === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        cx(
          'relative flex min-h-10 items-center gap-3 rounded-xl px-3 font-medium transition-colors duration-200',
          isActive ? 'text-ink' : 'text-ink-2 hover:bg-sunken hover:text-ink',
        )
      }
    >
      <page.icon aria-hidden size={19} strokeWidth={2} />
      <span className="flex-1">{page.label}</span>
      {count > 0 && (
        <span
          key={count}
          className="pop-in min-w-5.5 rounded-full bg-hot px-1.5 text-center text-xs leading-5.5 font-bold text-hot-ink"
        >
          {count}
          <span className="sr-only">{tr(' en attente', ' waiting')}</span>
        </span>
      )}
    </NavLink>
  );
}

/** On phones, the other pages are a grid of large buttons. */
function MenuTile({ page, count = 0, onClick }: { page: Page; count?: number; onClick: () => void }) {
  return (
    <NavLink
      to={page.to}
      onClick={onClick}
      className={({ isActive }) =>
        cx(
          'pop-in relative flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-center text-xs leading-tight font-semibold transition-[background-color,scale] active:scale-95',
          isActive ? 'bg-accent-soft text-accent' : 'bg-sunken text-ink',
        )
      }
    >
      <page.icon aria-hidden size={23} strokeWidth={1.9} />
      {page.label}
      {count > 0 && <Pip count={count} />}
    </NavLink>
  );
}

export function Layout() {
  const counts = useCounts();
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = usePresence(menuOpen, 180);
  const { pathname } = useLocation();
  const side = useRef<HTMLElement>(null);
  const marker = useMarker(side, '[aria-current="page"]', pathname);
  const bar = useRef<HTMLElement>(null);
  const barMarker = useMarker(bar, '[data-here="true"]', pathname);
  const isInMenu = [...WORK, ...LIFE, ...REST].some((page) => page.to === pathname);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="lg:flex">
      <aside className="on-door sticky top-3 m-3 me-0 hidden h-[calc(100dvh-1.5rem)] w-60 shrink-0 flex-col overflow-hidden rounded-[26px] p-3 shadow-soft lg:flex">
        <Studs className="absolute inset-x-10 bottom-12 hidden opacity-30 [mask-image:linear-gradient(black_45%,transparent)] [@media(min-height:890px)]:block" />
        <p className="wide relative flex items-center gap-2.5 px-2 pt-2 pb-5 text-xl font-bold">
          <Mark />
          Life OS
        </p>
        <Button
          look="primary"
          icon={Plus}
          className="relative mb-5 w-full"
          onClick={() => openDialog({ kind: 'capture' })}
        >
          {tr('Capturer', 'Capture')}
          <kbd className="ms-auto font-sans text-xs font-medium opacity-75">Ctrl K</kbd>
        </Button>
        <nav
          ref={side}
          aria-label={tr('Menu principal', 'Main menu')}
          className="no-scrollbar relative flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
        >
          {marker && (
            <span
              aria-hidden
              className="absolute inset-x-0 top-0 rounded-xl bg-accent-soft transition-[translate] duration-400 ease-glide"
              style={{ height: marker.height, translate: `0 ${marker.top}px` }}
            />
          )}
          {[MAIN, WORK, LIFE, REST].map((group) => (
            <div key={group[0]!.to} className="flex flex-col gap-0.5">
              {group.map((page) => (
                <MenuLink key={page.to} page={page} count={counts[page.to]} />
              ))}
            </div>
          ))}
        </nav>
        <SyncStatus className="relative mt-2" />
      </aside>

      <main className="mx-auto w-full max-w-6xl min-w-0 px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-9 lg:pt-8 lg:pb-14">
        <LocalDataBanner />
        <TimerBar />
        <Outlet />
      </main>

      {menu.isShown && (
        <div className="fixed inset-0 z-30 lg:hidden">
          <button
            type="button"
            aria-label={tr('Fermer le menu', 'Close the menu')}
            className={cx('absolute inset-0 bg-veil', menu.isLeaving ? 'fade-out' : 'fade-in')}
            onClick={() => setMenuOpen(false)}
          />
          <nav
            aria-label={tr('Autres pages', 'Other pages')}
            className={cx(
              'absolute inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] mx-auto max-w-md rounded-[26px] bg-surface p-3 shadow-pop',
              menu.isLeaving ? 'toast-out' : 'toast-in',
            )}
          >
            <div className="grid grid-cols-3 gap-2">
              {[...WORK, ...LIFE, ...REST].map((page) => (
                <MenuTile key={page.to} page={page} count={counts[page.to]} onClick={() => setMenuOpen(false)} />
              ))}
              <SyncStatus className="col-span-full justify-center rounded-2xl border border-line" />
            </div>
          </nav>
        </div>
      )}

      <nav
        ref={bar}
        aria-label={tr('Menu principal', 'Main menu')}
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 mx-auto grid max-w-md grid-cols-5 items-center rounded-[26px] border border-line bg-surface/92 p-1.5 shadow-pop backdrop-blur-xl lg:hidden"
      >
        {barMarker && (
          <span
            aria-hidden
            className="absolute left-0 rounded-[20px] bg-accent-soft transition-[translate,width] duration-400 ease-glide"
            style={{
              top: barMarker.top,
              width: barMarker.width,
              height: barMarker.height,
              translate: `${barMarker.left}px`,
            }}
          />
        )}
        {MAIN.slice(0, 2).map((page) => (
          <BottomLink key={page.to} page={page} />
        ))}
        <button
          type="button"
          aria-label={tr('Capturer', 'Capture')}
          onClick={() => openDialog({ kind: 'capture' })}
          className="group flex h-15 items-center justify-center"
        >
          <span className="flex size-13 items-center justify-center rounded-[20px] bg-fill text-fill-ink shadow-fill transition-[scale] duration-200 ease-spring group-active:scale-88">
            <Plus aria-hidden size={25} strokeWidth={2.4} />
          </span>
        </button>
        <BottomLink page={MAIN[2]!} count={counts['/taches']} />
        <button
          type="button"
          aria-expanded={menuOpen}
          data-here={isInMenu}
          onClick={() => setMenuOpen((open) => !open)}
          className={cx(BAR_ITEM, menuOpen || isInMenu ? 'text-accent' : 'text-ink-2')}
        >
          <Ellipsis
            aria-hidden
            size={22}
            className={cx('transition-[rotate] duration-300 ease-spring', menuOpen && 'rotate-90')}
          />
          {tr('Plus', 'More')}
          {!!counts['/budget'] && <Pip count={counts['/budget']} />}
        </button>
      </nav>
    </div>
  );
}

const BAR_ITEM =
  'relative flex h-15 min-w-0 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] font-semibold transition-[color,scale] duration-200 active:scale-94';

/** The drawing of the app icon: three moments of a day. */
function Mark() {
  return (
    <svg aria-hidden viewBox="0 0 64 64" className="size-8 shrink-0">
      <rect width="64" height="64" rx="18" fill="#ffffff" fillOpacity="0.16" />
      <rect x="13" y="15" width="24" height="9" rx="3.4" fill="#ffffff" />
      <rect x="23" y="28" width="28" height="9" rx="3.4" fill="#5c1240" />
      <rect x="13" y="41" width="17" height="9" rx="3.4" fill="#ffbcd6" />
    </svg>
  );
}

function BottomLink({ page, count = 0 }: { page: Page; count?: number }) {
  return (
    <NavLink
      to={page.to}
      end={page.to === '/'}
      data-here={useLocation().pathname === page.to}
      className={({ isActive }) => cx(BAR_ITEM, isActive ? 'text-accent' : 'text-ink-2')}
    >
      <page.icon aria-hidden size={22} />
      {page.label}
      {count > 0 && <Pip count={count} />}
    </NavLink>
  );
}

function Pip({ count }: { count: number }) {
  return (
    <span
      key={count}
      className="pop-in absolute top-1.5 left-1/2 ms-1.5 min-w-4.5 rounded-full bg-hot px-1 text-center text-[11px] leading-4.5 font-bold text-hot-ink"
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}
