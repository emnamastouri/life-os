import { X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNow, useSettings, useTable } from '@/data/hooks';
import type { VisionRow } from '@/data/schema';
import { capitalize, longDay, toTime } from '@/lib/dates';
import { tr } from '@/lib/i18n';
import { ACTIVITIES } from '@/lib/labels';
import { isCalm } from '@/lib/motion';
import { startScreensaver, stopScreensaver, useIdle, useScreensaver } from '@/lib/screensaver';
import { clock, useTimer } from '@/lib/timer';
import { buildScenes, ENCOURAGEMENTS, sortVisions, weekFacts, type Scene } from '@/lib/visions';
import { cx, Studs } from './ui';
import { VisionTile } from './VisionTile';

const SCENE_MS = 9000;
const EXIT_MS = 260;
/** Pixels: a mouse that is only bumped does not wake the app. */
const NUDGE = 14;

const start = (): void => void startScreensaver('auto');

/** The vision board fills the screen when nobody touches the app for a while. */
export function Screensaver() {
  const { screensaver } = useSettings();
  const rows = useTable('visions');
  const visions = useMemo(() => sortVisions(rows.filter((vision) => !vision.done_on)), [rows]);
  const state = useScreensaver();
  const isEmpty = visions.length === 0;
  useIdle(isEmpty || state ? null : screensaver, start);
  useEffect(() => {
    if (state && isEmpty) stopScreensaver();
  }, [state, isEmpty]);
  return state && !isEmpty ? <Show visions={visions} isAuto={state === 'auto'} /> : null;
}

function Show({ visions, isAuto }: { visions: VisionRow[]; isAuto: boolean }) {
  const window_ = useRef<HTMLDialogElement>(null);
  const [scenes] = useState(() => buildScenes(visions));
  const [first] = useState(() => Math.floor(Math.random() * ENCOURAGEMENTS.length));
  const [at, setAt] = useState(0);
  const [isLeaving, setLeaving] = useState(false);
  const from = useRef<{ x: number; y: number } | null>(null);

  const leave = useCallback((): void => {
    setLeaving(true);
    setTimeout(stopScreensaver, isCalm() ? 0 : EXIT_MS);
  }, []);

  useEffect(() => {
    const dialog = window_.current;
    if (!dialog?.open) dialog?.showModal();
    // Asked for on purpose, it stays on like a picture frame. Otherwise the device sleeps when it usually does.
    let lock: WakeLockSentinel | undefined;
    let isGone = false;
    if (!isAuto) {
      navigator.wakeLock?.request('screen').then(
        (granted) => {
          if (isGone) void granted.release();
          else lock = granted;
        },
        () => undefined,
      );
    }
    // Escape leaves the whole screen before the page hears about the key.
    const onScreen = (): void => {
      if (!document.fullscreenElement) stopScreensaver();
    };
    document.addEventListener('fullscreenchange', onScreen);
    return () => {
      isGone = true;
      void lock?.release();
      document.removeEventListener('fullscreenchange', onScreen);
      dialog?.close();
    };
  }, [isAuto]);

  useEffect(() => {
    const id = setTimeout(() => setAt(at + 1), SCENE_MS);
    return () => clearTimeout(id);
  }, [at]);

  return (
    <dialog
      ref={window_}
      aria-label={tr('Écran de veille', 'Screensaver')}
      data-leaving={isLeaving}
      className="veille"
      onCancel={(event) => {
        event.preventDefault();
        leave();
      }}
      // Some browsers close it themselves, on the back gesture for example.
      onClose={(event) => !event.currentTarget.open && stopScreensaver()}
      onClick={leave}
      onKeyDown={(event) => {
        if (event.key === 'Tab') return;
        event.preventDefault();
        if (event.key === 'ArrowRight') setAt(at + 1);
        else if (event.key === 'ArrowLeft') setAt(Math.max(0, at - 1));
        else leave();
      }}
      onPointerMove={(event) => {
        if (!isAuto || event.pointerType !== 'mouse') return;
        from.current ??= { x: event.clientX, y: event.clientY };
        if (Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) > NUDGE) leave();
      }}
    >
      {/* The previous scene stays below while the new one appears. */}
      {(at > 0 ? [at - 1, at] : [at]).map((n) => (
        <div key={n} aria-hidden={n !== at} className="scene absolute inset-0">
          <SceneView
            scene={scenes[n % scenes.length]!}
            visions={visions}
            line={ENCOURAGEMENTS[(first + n) % ENCOURAGEMENTS.length]!}
            drift={n % 3}
          />
        </div>
      ))}
      <Corner />
      <button
        type="button"
        aria-label={tr("Revenir à l'application", 'Back to the app')}
        className="absolute end-4 top-[calc(1rem+env(safe-area-inset-top))] flex size-11 items-center justify-center rounded-full bg-black/35 text-white outline-offset-2 focus-visible:outline-white"
      >
        <X aria-hidden size={20} />
      </button>
    </dialog>
  );
}

/** The time, the date, and the work timer when it runs. */
function Corner() {
  const { today, minutes } = useNow();
  const { timer, ms } = useTimer();
  return (
    <p className="on-image absolute start-5 top-[calc(1.1rem+env(safe-area-inset-top))] text-white sm:start-8 sm:top-7">
      <span className="wide block text-3xl leading-none font-bold tabular-nums sm:text-4xl">{toTime(minutes)}</span>
      <span className="mt-1.5 block font-medium">{capitalize(longDay(today))}</span>
      {timer && (
        <span className="block font-medium tabular-nums">
          {ACTIVITIES[timer.activity]} {clock(ms)}
        </span>
      )}
    </p>
  );
}

const DRIFTS = ['drift-in', 'drift-side', 'drift-out'];
const TITLE = 'wide text-[clamp(2.1rem,6.4vw,5.6rem)] leading-[1.02] font-bold text-balance wrap-anywhere';
const LINE = 'mt-4 max-w-[46ch] text-lg font-medium text-pretty sm:text-2xl';
const FOOT = 'pb-[calc(2.5rem+env(safe-area-inset-bottom))] sm:pb-14';

function SceneView({
  scene,
  visions,
  line,
  drift,
}: {
  scene: Scene;
  visions: VisionRow[];
  line: string;
  drift: number;
}) {
  if (scene.kind === 'wall') return <Wall visions={visions} />;
  const { words, why, image, look } = scene.vision;
  const movement = DRIFTS[drift]!;
  if (image) return <ImageScene {...{ words, image, movement }} line={why || line} />;
  return (
    <div data-look={look} className="look absolute inset-0 flex flex-col justify-center px-6 sm:px-[9vw]">
      <Studs className={cx('absolute -end-20 -top-10 h-[120%] opacity-10 [--ink:#fff]', movement)} />
      <div className="rise relative">
        <p className={TITLE}>{words}</p>
        <p className={LINE}>{why || line}</p>
      </div>
    </div>
  );
}

function ImageScene({
  words,
  image,
  movement,
  line,
}: {
  words: string;
  image: string;
  movement: string;
  line: string;
}) {
  // A tall photo on a wide screen would lose most of itself: it is then framed instead of cut.
  const [fit, setFit] = useState<'full' | 'framed' | null>(null);
  const measure = (img: HTMLImageElement): void => {
    const gap = img.naturalWidth / img.naturalHeight / (window.innerWidth / window.innerHeight);
    setFit(Math.max(gap, 1 / gap) < 1.5 ? 'full' : 'framed');
  };
  const text = (
    <div className="rise on-image relative text-white">
      {words && (
        <p dir="auto" className={TITLE}>
          {words}
        </p>
      )}
      <p
        dir="auto"
        className={words ? LINE : 'wide max-w-[24ch] text-3xl leading-tight font-bold text-balance sm:text-5xl'}
      >
        {line}
      </p>
    </div>
  );
  return (
    <>
      <img
        src={image}
        alt=""
        onLoad={(event) => measure(event.currentTarget)}
        className={cx(
          'absolute inset-0 size-full object-cover',
          fit === 'framed' ? 'scale-125 blur-3xl brightness-40' : movement,
          !fit && 'opacity-0',
        )}
      />
      {fit === 'full' && (
        <>
          <div className="scrim-top absolute inset-x-0 top-0 h-40" />
          <div className={cx('scrim absolute inset-x-0 bottom-0 px-6 pt-32 sm:px-[7vw]', FOOT)}>{text}</div>
        </>
      )}
      {fit === 'framed' && (
        <div
          className={cx(
            'absolute inset-0 flex flex-col justify-center gap-7 px-6 pt-28 landscape:flex-row-reverse landscape:items-center landscape:justify-between landscape:gap-[6vw] landscape:px-[7vw] landscape:pt-12',
            FOOT,
          )}
        >
          <img
            src={image}
            alt=""
            className="min-h-0 max-w-full self-center rounded-[28px] object-contain shadow-pop landscape:max-h-full landscape:max-w-[46vw]"
          />
          <div className="shrink-0 landscape:min-w-0 landscape:flex-1 landscape:shrink">{text}</div>
        </div>
      )}
    </>
  );
}

/**
 * Enough to fill the columns of a large screen. A small board is repeated, shifted by one each time so that an image
 * does not line up with itself.
 */
const WALL_TILES = 48;

/** The whole board, sliding slowly behind a few true words about the week. */
function Wall({ visions }: { visions: VisionRow[] }) {
  const { today } = useNow();
  const { name } = useSettings();
  const tasks = useTable('tasks');
  const sessions = useTable('research_sessions');
  const lessons = useTable('lessons');
  const facts = weekFacts(today, { tasks, sessions, lessons });
  const tiles = Array.from(
    { length: Math.max(WALL_TILES, visions.length) },
    (_, n) => visions[(n + Math.floor(n / visions.length)) % visions.length]!,
  );
  return (
    <>
      <div className="wall absolute -inset-x-[14%] -top-[14%] -bottom-[45%] columns-2 gap-3 sm:columns-3 lg:columns-5 lg:gap-4">
        {tiles.map((vision, n) => (
          <VisionTile key={n} vision={vision} className="mb-3 break-inside-avoid lg:mb-4" />
        ))}
      </div>
      <div className="scrim-top absolute inset-x-0 top-0 h-40" />
      <div className="wall-veil absolute inset-0 flex flex-col items-center justify-center px-6 text-center text-white">
        <div className="rise on-image flex flex-col items-center">
          <p className={TITLE}>
            {name
              ? tr(`Tout ça t'attend, ${name}`, `All this is waiting for you, ${name}`)
              : tr("Tout ça t'attend", 'All this is waiting for you')}
          </p>
          <p className={LINE}>{facts || ENCOURAGEMENTS[0]}</p>
        </div>
      </div>
    </>
  );
}
