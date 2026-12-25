import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** The person asked the system for less movement: everything then happens at once. */
export const isCalm = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the chosen element of a group is, so that a single marker can slide from one to the next.
 * `key` is anything that changes with the choice.
 */
export function useMarker(group: RefObject<HTMLElement | null>, selector: string, key: unknown): Box | null {
  const [box, setBox] = useState<Box | null>(null);
  useLayoutEffect(() => {
    const chosen = group.current?.querySelector<HTMLElement>(selector);
    if (!group.current || !chosen) return setBox(null);
    const place = (): void =>
      setBox((before) => {
        const next = {
          left: chosen.offsetLeft,
          top: chosen.offsetTop,
          width: chosen.offsetWidth,
          height: chosen.offsetHeight,
        };
        const isSame = before && (Object.keys(next) as (keyof Box)[]).every((side) => before[side] === next[side]);
        return isSame ? before : next;
      });
    place();
    // The typeface may load later, a count may appear, the window may change.
    const watcher = new ResizeObserver(place);
    watcher.observe(group.current);
    watcher.observe(chosen);
    return () => watcher.disconnect();
  }, [group, selector, key]);
  return box;
}

/** Keeps something on screen for the time of its exit. */
export function usePresence(isOpen: boolean, ms: number): { isShown: boolean; isLeaving: boolean } {
  const [isLate, setIsLate] = useState(false);
  const wasOpen = useRef(isOpen);
  useLayoutEffect(() => {
    if (wasOpen.current && !isOpen && !isCalm()) {
      setIsLate(true);
      const id = setTimeout(() => setIsLate(false), ms);
      wasOpen.current = isOpen;
      return () => {
        clearTimeout(id);
        setIsLate(false);
      };
    }
    wasOpen.current = isOpen;
  }, [isOpen, ms]);
  return { isShown: isOpen || isLate, isLeaving: !isOpen && isLate };
}

const PETALS = ['#e23a83', '#f77fb2', '#c81e66', '#ff9ec5', '#ffd9e8'];

/** A few bougainvillea petals, for a finished task or a goal that is reached. */
export function petals(from: Element | null, count: number): void {
  if (isCalm() || !document.body.animate) return;
  const box = from?.getBoundingClientRect();
  const x = box ? box.left + box.width / 2 : window.innerWidth / 2;
  const y = box ? box.top + box.height / 2 : window.innerHeight * 0.55;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:70';
  document.body.append(layer);
  const isBig = count > 12;
  const falls = Array.from({ length: count }, (_, i) => {
    const petal = document.createElement('span');
    const size = (isBig ? 9 : 6) + Math.random() * (isBig ? 8 : 4);
    petal.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${size}px;height:${size * 0.8}px;border-radius:80% 10% 80% 30%;background:${PETALS[i % PETALS.length]}`;
    layer.append(petal);
    const angle = (i / count) * Math.PI * 2 + Math.random();
    const reach = (isBig ? 110 : 26) * (0.5 + Math.random() * 0.9);
    const dx = Math.cos(angle) * reach * (isBig ? 1.7 : 1);
    const dy = Math.sin(angle) * reach - (isBig ? 90 : 8);
    const turn = Math.random() * 720 - 360;
    return petal.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 1 },
        {
          transform: `translate(${dx}px, ${dy}px) rotate(${turn / 2}deg) scale(1)`,
          opacity: 1,
          offset: 0.35,
          easing: 'cubic-bezier(0.4, 0, 0.8, 0.6)',
        },
        {
          transform: `translate(${dx * 1.35}px, ${dy + (isBig ? 330 : 46)}px) rotate(${turn}deg) scale(0.8)`,
          opacity: 0,
        },
      ],
      {
        duration: (isBig ? 1900 : 750) + Math.random() * 500,
        easing: 'cubic-bezier(0.1, 0.8, 0.3, 1)',
        fill: 'forwards',
      },
    ).finished;
  });
  void Promise.allSettled(falls).then(() => layer.remove());
}
