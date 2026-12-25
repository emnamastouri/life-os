import { Pause, Play, Square, Trash2 } from 'lucide-react';
import { useEffect } from 'react';
import { today } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { ACTIVITIES } from '@/lib/labels';
import {
  checkTarget,
  clearTimer,
  clock,
  elapsedMs,
  pauseTimer,
  restoreTimer,
  resumeTimer,
  useTimer,
} from '@/lib/timer';
import { openDialog } from './dialogs';
import { toast } from './toast';
import { Button, cx, IconButton } from './ui';

/** Visible on every page while a research session is running. */
export function TimerBar() {
  const { timer, ms } = useTimer();
  const remaining = timer?.target ? timer.target * 60_000 - ms : null;

  useEffect(() => {
    checkTarget();
    document.title = timer ? `${clock(remaining !== null && remaining > 0 ? remaining : ms)} · Life OS` : 'Life OS';
  });

  if (!timer) return null;
  const share = timer.target ? Math.min(1, ms / (timer.target * 60_000)) : 0;

  const stop = (): void => {
    pauseTimer();
    const minutes = Math.round(elapsedMs(timer) / 60_000);
    if (minutes === 0) {
      clearTimer();
      toast(tr("Session de moins d'une minute, non enregistrée", 'Session shorter than a minute, not saved'));
      return;
    }
    openDialog({
      kind: 'session',
      draft: { date: today(), minutes, activity: timer.activity, note: timer.note },
      onSaved: () => {
        clearTimer();
        toast(tr('Temps de recherche enregistré', 'Research time saved'));
      },
    });
  };

  return (
    <section
      aria-label={tr('Session de recherche en cours', 'Research session in progress')}
      className="enter on-door relative mb-5 flex flex-wrap items-center gap-x-2 gap-y-1 overflow-hidden rounded-card py-3 ps-4 pe-3 shadow-soft sm:gap-x-4 sm:ps-5"
    >
      {share > 0 && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1 origin-left bg-white/70 transition-[scale] duration-1000 ease-linear"
          style={{ scale: `${share} 1` }}
        />
      )}
      <span
        aria-hidden
        className={cx('size-2.5 rounded-full', timer.startedAt === null ? 'bg-ink-3' : 'breathe bg-white')}
      />
      <p className="wide me-auto text-2xl font-semibold tabular-nums sm:me-0 sm:text-3xl">
        {clock(remaining !== null && remaining > 0 ? remaining : ms)}
      </p>
      <p className="flex min-w-0 basis-full flex-wrap gap-x-3 pb-1 text-sm max-sm:order-last sm:block sm:flex-1 sm:basis-0 sm:pb-0">
        <span className="font-medium sm:block">{timer.note || ACTIVITIES[timer.activity]}</span>
        <span className="text-ink-2">
          {timer.startedAt === null
            ? tr('En pause', 'Paused')
            : remaining === null
              ? tr('Session libre', 'Open session')
              : remaining > 0
                ? tr(`Bloc de ${timer.target} min`, `${timer.target} min block`)
                : tr(`Bloc de ${timer.target} min terminé`, `${timer.target} min block finished`)}
        </span>
      </p>
      {timer.startedAt === null ? (
        <>
          <IconButton
            icon={Trash2}
            label={tr('Abandonner cette session', 'Discard this session')}
            onClick={() => {
              clearTimer();
              toast(tr('Session abandonnée', 'Session discarded'), () => restoreTimer(timer));
            }}
          />
          <IconButton icon={Play} label={tr('Reprendre', 'Resume')} onClick={resumeTimer} />
        </>
      ) : (
        <IconButton icon={Pause} label={tr('Mettre en pause', 'Pause')} onClick={pauseTimer} />
      )}
      <Button look="primary" small icon={Square} onClick={stop}>
        {tr('Terminer', 'Finish')}
      </Button>
    </section>
  );
}
