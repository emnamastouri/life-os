import type { Day } from '@/data/schema';
import { daysBetween } from './dates';

const LATITUDE = 36.8;
/** The sun is at its highest around 12:20 on Tunisian clocks. */
const NOON = 12 * 60 + 20;
const RAD = Math.PI / 180;

/** Sunrise and sunset in Tunis, in minutes since midnight, right to a few minutes. */
export function sunTimes(day: Day): { rise: number; set: number } {
  const n = daysBetween(`${day.slice(0, 4)}-01-01`, day) + 1;
  const tilt = -23.44 * Math.cos((2 * Math.PI * (n + 10)) / 365);
  // The clock and the sun drift apart by up to 16 minutes during the year.
  const b = (2 * Math.PI * (n - 81)) / 364;
  const drift = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const half =
    Math.acos(
      (Math.sin(-0.833 * RAD) - Math.sin(LATITUDE * RAD) * Math.sin(tilt * RAD)) /
        (Math.cos(LATITUDE * RAD) * Math.cos(tilt * RAD)),
    ) /
    RAD /
    15;
  return { rise: Math.round(NOON - drift - half * 60), set: Math.round(NOON - drift + half * 60) };
}

export type Phase = 'night' | 'dawn' | 'day' | 'golden' | 'dusk';

export function phaseAt(minutes: number, { rise, set }: { rise: number; set: number }): Phase {
  if (minutes < rise - 45 || minutes >= set + 50) return 'night';
  if (minutes < rise + 40) return 'dawn';
  if (minutes < set - 75) return 'day';
  return minutes < set + 5 ? 'golden' : 'dusk';
}

/** The part of the day, or of the night, already gone: 0 to 1. */
export function shareAt(minutes: number, { rise, set }: { rise: number; set: number }): number {
  const isDay = minutes >= rise && minutes <= set;
  const start = isDay ? rise : set;
  const length = isDay ? set - rise : 24 * 60 - (set - rise);
  return Math.min(1, ((minutes - start + 48 * 60) % (24 * 60)) / length);
}

/** Height of the sun, or of the moon at night: 0 at the horizon, 1 at the top. */
export function heightAt(minutes: number, sun: { rise: number; set: number }): number {
  return Math.sin(Math.PI * shareAt(minutes, sun));
}
