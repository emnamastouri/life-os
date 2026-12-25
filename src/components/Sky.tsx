import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import type { Day } from '@/data/schema';
import { isCalm } from '@/lib/motion';
import { heightAt, phaseAt, shareAt, sunTimes } from '@/lib/sun';
import { cx } from './ui';

/**
 * The gulf of Tunis seen from Sidi Bou Said, in the light of the current hour.
 * `at` gives the horizontal place of a minute of the day (0 to 1), so that the sun stands above the timeline.
 */
export function Sky({
  day,
  minutes,
  at,
  children,
  className,
  tall = false,
}: {
  day: Day;
  minutes: number;
  at: (minutes: number) => number;
  children?: ReactNode;
  className?: string;
  /** The picture stands alone, without the timeline under it. */
  tall?: boolean;
}) {
  const sun = useMemo(() => sunTimes(day), [day]);
  const phase = phaseAt(minutes, sun);
  const isMoon = minutes < sun.rise || minutes > sun.set;
  /** The sun follows the timeline. The moon rises from the gulf and stays above the water. */
  const across = (time: number): number =>
    isMoon ? 0.14 + 0.5 * shareAt(time, sun) : Math.min(0.96, Math.max(0.04, at(time)));
  const place = (time: number): string => {
    const x = across(time);
    // Under the title on the left, higher where the sky is free.
    const free = Math.min(1, Math.max(0, (x - 0.45) / 0.2));
    const lift = heightAt(time, sun) * (tall ? 1 : 0.66 + 0.5 * free);
    return `translate(${(x * 100).toFixed(2)}%, calc(var(--rise) * ${(-lift).toFixed(3)}))`;
  };
  const now = place(minutes);

  // On arrival, the sun climbs from the horizon to its place.
  const orb = useRef<HTMLDivElement>(null);
  const path = useRef(place);
  path.current = place;
  useEffect(() => {
    if (isCalm() || !orb.current) return;
    const start = isMoon ? sun.set - (minutes < sun.rise ? 24 * 60 : 0) : sun.rise;
    const steps = Array.from({ length: 13 }, (_, i) => ({
      transform: path.current(start + ((minutes - start) * i) / 12),
    }));
    const climb = orb.current.animate(steps, { duration: 1500, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' });
    return () => climb.cancel();
    // Only once: afterwards, the sun moves by itself, a little every minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      data-phase={phase}
      className={cx(
        'sky relative isolate overflow-hidden [--rise:56px] [--sea:44px] sm:[--rise:72px] sm:[--sea:56px]',
        tall && 'lg:[--rise:40dvh] lg:[--sea:11dvh]',
        className,
      )}
    >
      {(phase === 'night' || phase === 'dusk') && <Stars />}
      <div aria-hidden className="absolute inset-x-0 bottom-(--sea)">
        <div ref={orb} className="absolute inset-x-0 bottom-0" style={{ transform: now }}>
          <span
            className="absolute bottom-0 left-0 size-10 -translate-x-1/2 translate-y-1/2 rounded-full sm:size-12"
            style={{
              background: isMoon ? 'radial-gradient(circle at 34% 34%, var(--orb) 58%, #d5d3cf 60%)' : 'var(--orb)',
              boxShadow: '0 0 0 9px color-mix(in srgb, var(--halo) 45%, transparent), 0 0 44px 12px var(--halo)',
            }}
          />
        </div>
        {/* Mount Bou Kornine and its two horns, on the other side of the gulf. */}
        <svg
          viewBox="0 0 400 60"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-[6%] h-7 w-[62%] sm:h-10 sm:w-[46%]"
        >
          <path
            d="M0 60C46 54 70 47 104 40c22-5 32-19 50-30 7-4 13 4 19 10 6 5 10 1 17-7 6-7 13-8 20 0 17 17 34 24 62 30 42 8 82 11 128 17Z"
            fill="var(--mount)"
          />
        </svg>
      </div>
      <Sea x={across(minutes)} />
      <Village tall={tall} />
      <div className="relative">{children}</div>
    </div>
  );
}

const STARS = Array.from({ length: 34 }, (_, i) => ({
  x: (i * 61.8 + 7) % 100,
  y: (i * 37.3 + 4) % 62,
  size: i % 7 === 0 ? 2.5 : i % 3 === 0 ? 2 : 1.4,
}));

function Stars() {
  return (
    <div aria-hidden className="absolute inset-0">
      {STARS.map(({ x, y, size }, i) => (
        <span
          key={x}
          className={cx('absolute rounded-full bg-white/80', i % 5 === 0 && 'twinkle')}
          style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, '--i': i } as CSSProperties}
        />
      ))}
    </div>
  );
}

function Sea({ x }: { x: number }) {
  return (
    <div
      aria-hidden
      className="absolute inset-x-0 bottom-0 h-(--sea)"
      style={{ background: 'linear-gradient(to bottom, var(--sea-1), var(--sea-2))' }}
    >
      {[34, 58, 26, 72, 40].map((width, i) => (
        <span
          key={width}
          className="twinkle absolute h-[2px] -translate-x-1/2 rounded-full bg-(--glint)"
          style={
            {
              left: `${x * 100 + (i % 2 ? 1.2 : -0.8)}%`,
              top: 5 + i * 8,
              width,
              opacity: 0.6 - i * 0.09,
              '--i': i * 1.7,
            } as CSSProperties
          }
        />
      ))}
      <svg viewBox="0 0 30 34" className="sail absolute -top-4 left-[24%] h-7">
        <path d="M14 2v22H3C8 18 12 11 14 2Z" fill="var(--wall)" />
        <path d="M16 6c5 5 8 11 9 18h-9Z" fill="var(--shade)" />
        <path d="M2 26h25l-4 5H6Z" fill="var(--gate)" />
      </svg>
    </div>
  );
}

/* -- the village ------------------------------------------------------------ */

type Opening = [kind: 'gate' | 'window' | 'bay', x: number, y: number, size: number];

/** A white cube: light on the left, where the sea is, shade on the right. */
function House({
  x,
  y,
  w,
  h,
  dome,
  openings = [],
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  dome?: number;
  openings?: Opening[];
}) {
  const side = Math.round(w * 0.24);
  return (
    <g>
      {dome && (
        <>
          <path d={`M${x + w / 2 - dome} ${y + 1}a${dome} ${dome} 0 0 1 ${dome * 2} 0Z`} fill="var(--wall)" />
          <path
            d={`M${x + w / 2 + dome * 0.35} ${y - dome * 0.94}a${dome} ${dome} 0 0 1 ${dome * 0.65} ${dome * 0.94 + 1}h-${dome * 0.5}q${dome * 0.1} -${dome * 0.5} -${dome * 0.15} -${dome * 0.94}Z`}
            fill="var(--shade)"
          />
          <path d={`M${x + w / 2} ${y - dome - 7}v8`} stroke="var(--gate)" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      <path d={`M${x} ${y}h${w}v${h}h-${w}Z`} fill="var(--wall)" />
      <path d={`M${x + w - side} ${y}h${side}v${h}h-${side}Z`} fill="var(--shade)" />
      <path d={`M${x - 2} ${y - 3}h${w + 4}v5h-${w + 4}Z`} fill="var(--wall)" />
      <path d={`M${x + w - side} ${y - 3}h${side + 2}v5h-${side + 2}Z`} fill="var(--shade)" />
      {openings.map(([kind, dx, dy, size]) => {
        const [left, top, r] = [x + dx, y + dy, size / 2];
        if (kind === 'bay') {
          // The carved wooden balcony, closed and painted.
          return (
            <g key={`${dx} ${dy}`}>
              <path d={`M${left} ${top}h${size}v${size * 1.05}h-${size}Z`} fill="var(--gate)" />
              <path
                d={`M${left + size / 3} ${top + 2}v${size - 2}M${left + (size * 2) / 3} ${top + 2}v${size - 2}M${left + 1} ${top + size / 2}h${size - 2}`}
                stroke="var(--wall)"
                strokeOpacity="0.45"
                strokeWidth="1"
              />
              <path d={`M${left - 2} ${top}h${size + 4}l-3 -4h-${size - 2}Z`} fill="var(--gate)" />
            </g>
          );
        }
        const height = kind === 'gate' ? size * 1.5 : size * 1.25;
        return (
          <g key={`${dx} ${dy}`}>
            <path
              d={`M${left} ${top + height}v-${height - r}a${r} ${r} 0 0 1 ${size} 0v${height - r}Z`}
              fill={kind === 'gate' ? 'var(--gate)' : 'var(--glass)'}
            />
            {kind === 'gate' && (
              <path
                d={`M${left + r} ${top + 2}v${height - 2}`}
                stroke="var(--wall)"
                strokeOpacity="0.5"
                strokeWidth="1"
              />
            )}
          </g>
        );
      })}
    </g>
  );
}

function Cypress({ x, y, h }: { x: number; y: number; h: number }) {
  return (
    <path
      d={`M${x} ${y}c-${h * 0.2} -${h * 0.2} -${h * 0.13} -${h * 0.72} 0 -${h}c${h * 0.13} ${h * 0.28} ${h * 0.2} ${h * 0.8} 0 ${h}Z`}
      fill="var(--tree)"
    />
  );
}

/** Bougainvillea falling from a wall. */
function Flowers({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M-4 0c10-9 34-10 46 1 8 8 4 17 2 25-2 9-6 14-10 13-5-1-3-12-9-17-6-6-14-3-20-6C-2 12-10 7-4 0Z"
        fill="var(--tree)"
      />
      {[
        [2, 4, 5],
        [11, -1, 6],
        [22, -2, 6.5],
        [33, 1, 6],
        [40, 8, 5.5],
        [15, 8, 5],
        [28, 9, 5.5],
        [38, 18, 5],
        [34, 27, 4.5],
        [30, 34, 3.5],
      ].map(([cx_, cy, r], i) => (
        <circle key={cx_} cx={cx_} cy={cy} r={r} fill={i % 3 === 1 ? 'var(--petal-2)' : 'var(--petal)'} />
      ))}
    </g>
  );
}

function Village({ tall }: { tall: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 560 250"
      className={cx(
        'absolute end-0 bottom-0 h-[62%] max-h-52 w-auto max-w-none sm:h-[86%] sm:max-h-64',
        tall ? 'lg:-end-6 lg:h-[40%] lg:max-h-none' : 'max-sm:-end-24',
      )}
    >
      <path d="M0 250c30-12 52-34 96-48 66-22 118-26 190-62 70-34 150-62 274-68v178Z" fill="var(--hill)" />
      <Cypress x={318} y={150} h={62} />
      <Cypress x={338} y={146} h={78} />
      {/* The minaret stands above the village. */}
      <House x={505} y={26} w={25} h={90} openings={[['window', 5, 14, 9]]} />
      <House x={510} y={10} w={15} h={14} dome={6} />
      <House
        x={420}
        y={70}
        w={84}
        h={70}
        dome={24}
        openings={[
          ['window', 12, 20, 11],
          ['window', 34, 20, 11],
        ]}
      />
      <House
        x={352}
        y={102}
        w={76}
        h={60}
        openings={[
          ['window', 12, 14, 10],
          ['bay', 34, 14, 17],
        ]}
      />
      <House
        x={494}
        y={96}
        w={70}
        h={70}
        openings={[
          ['window', 12, 16, 11],
          ['window', 32, 16, 11],
        ]}
      />
      <Cypress x={492} y={170} h={56} />
      <House
        x={262}
        y={138}
        w={82}
        h={54}
        dome={19}
        openings={[
          ['window', 14, 16, 10],
          ['window', 34, 16, 10],
        ]}
      />
      <House
        x={404}
        y={140}
        w={92}
        h={64}
        openings={[
          ['gate', 40, 26, 24],
          ['window', 12, 16, 11],
        ]}
      />
      <path d="M150 250c44-30 118-46 190-52 80-8 150-16 220-18v70Z" fill="var(--hill-2)" />
      <House
        x={184}
        y={172}
        w={74}
        h={48}
        openings={[
          ['window', 12, 14, 10],
          ['gate', 34, 17, 17],
        ]}
      />
      <Cypress x={270} y={226} h={50} />
      <House
        x={290}
        y={182}
        w={100}
        h={60}
        openings={[
          ['window', 12, 14, 11],
          ['bay', 42, 13, 21],
        ]}
      />
      <House
        x={446}
        y={178}
        w={118}
        h={74}
        openings={[
          ['gate', 50, 24, 31],
          ['window', 16, 18, 13],
          ['window', 92, 18, 12],
        ]}
      />
      <Flowers x={444} y={174} scale={1.05} />
      <Flowers x={354} y={180} scale={0.8} />
      <Flowers x={398} y={138} scale={0.62} />
      <House x={128} y={208} w={50} h={34} openings={[['window', 10, 11, 9]]} />
    </svg>
  );
}
