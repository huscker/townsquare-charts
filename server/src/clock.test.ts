import { expect, test } from "vitest";
import { type Clock, isComplete, isLocked, lockedCount } from "./clock.ts";

const clock = (overrides: Partial<Clock> = {}): Clock => ({
  seats: 4,
  nominee: 1,
  startedAt: 10_000,
  pausedAt: null,
  speed: 1000,
  ...overrides,
});

const lockedSeats = (subject: Clock, now: number) =>
  [0, 1, 2, 3].filter((seat) => isLocked(subject, seat, now));

test("seats lock from the one after the nominee round to the nominee", () => {
  const running = clock();
  expect(lockedSeats(running, 10_999)).toEqual([]);
  expect(lockedSeats(running, 11_000)).toEqual([2]);
  expect(lockedSeats(running, 12_000)).toEqual([2, 3]);
  expect(lockedSeats(running, 13_000)).toEqual([0, 2, 3]);
  expect(isComplete(running, 13_999)).toBe(false);
  expect(lockedSeats(running, 14_000)).toEqual([0, 1, 2, 3]);
  expect(isComplete(running, 14_000)).toBe(true);
  expect(lockedCount(running, 60_000)).toBe(4);
});

test("a countdown leads the clock and nothing locks before it starts", () => {
  const counting = clock({ startedAt: 14_000 });
  expect(lockedCount(counting, 10_000)).toBe(0);
  expect(lockedCount(counting, 14_999)).toBe(0);
  expect(lockedCount(counting, 15_000)).toBe(1);
  expect(lockedCount(clock({ startedAt: null }), 60_000)).toBe(0);
  expect(isComplete(clock({ startedAt: null }), 60_000)).toBe(false);
});

test("a paused clock holds its locks and resuming shifts them by the pause", () => {
  const paused = clock({ pausedAt: 11_500 });
  expect(lockedSeats(paused, 50_000)).toEqual([2]);
  const resumed = clock({ startedAt: 10_000 + 50_000 - 11_500 });
  expect(lockedSeats(resumed, 50_499)).toEqual([2]);
  expect(lockedSeats(resumed, 50_500)).toEqual([2, 3]);
  expect(isComplete(resumed, 52_499)).toBe(false);
  expect(isComplete(resumed, 52_500)).toBe(true);
});
