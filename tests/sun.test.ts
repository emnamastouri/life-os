import { expect, it } from 'vitest';
import { heightAt, phaseAt, sunTimes } from '@/lib/sun';

const near = (value: number, hour: number, minute: number): void =>
  expect(Math.abs(value - (hour * 60 + minute))).toBeLessThanOrEqual(8);

it('knows when the sun rises and sets, in winter and in summer', () => {
  const winter = sunTimes('2026-12-21');
  near(winter.rise, 7, 27);
  near(winter.set, 17, 7);
  const summer = sunTimes('2027-06-21');
  near(summer.rise, 5, 2);
  near(summer.set, 19, 40);
});

it('follows the light of the day', () => {
  const sun = { rise: 450, set: 1030 };
  expect([0, 420, 500, 720, 1000, 1050, 1300].map((minutes) => phaseAt(minutes, sun))).toEqual([
    'night',
    'dawn',
    'day',
    'day',
    'golden',
    'dusk',
    'night',
  ]);
  expect(heightAt(740, sun)).toBeCloseTo(1);
  expect(heightAt(450, sun)).toBeCloseTo(0);
  // Half of the night: the moon is at its highest.
  expect(heightAt((740 + 720) % 1440, sun)).toBeCloseTo(1);
});
