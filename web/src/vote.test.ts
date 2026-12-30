import { expect, test } from "vitest";
import type { Clock } from "../../server/src/clock.ts";
import {
  countedVotes,
  handPosition,
  hasStarted,
  isCountingDown,
} from "./vote.ts";

const clock = (overrides: Partial<Clock> = {}): Clock => ({
  seats: 4,
  nominee: 1,
  startedAt: 10_000,
  pausedAt: null,
  speed: 1000,
  ...overrides,
});

test("the hand rests on the nominee, then leads each voter round to the nominee", () => {
  expect(handPosition(clock({ startedAt: null }), 60_000)).toBe(1);
  expect(handPosition(clock(), 9_999)).toBe(1);
  expect(handPosition(clock(), 10_000)).toBe(2);
  expect(handPosition(clock(), 11_000)).toBe(3);
  expect(handPosition(clock(), 12_999)).toBe(4);
  expect(handPosition(clock(), 13_000)).toBe(5);
  expect(handPosition(clock(), 60_000)).toBe(5);
  expect(handPosition(clock({ pausedAt: 11_500 }), 60_000)).toBe(3);
});

test("a countdown runs until the start unless the clock is paused", () => {
  expect(isCountingDown(clock(), 6_000)).toBe(true);
  expect(isCountingDown(clock(), 9_999)).toBe(true);
  expect(isCountingDown(clock(), 10_000)).toBe(false);
  expect(isCountingDown(clock({ pausedAt: 8_000 }), 9_000)).toBe(false);
  expect(isCountingDown(clock({ startedAt: null }), 0)).toBe(false);
  expect(hasStarted(clock(), 9_999)).toBe(false);
  expect(hasStarted(clock(), 10_000)).toBe(true);
  expect(hasStarted(clock({ pausedAt: 9_000 }), 60_000)).toBe(false);
});

test("raised hands count once the clock passes them and all count before it starts", () => {
  const hands = [0, 2];
  expect(countedVotes(clock({ startedAt: null }), hands, 60_000)).toBe(2);
  expect(countedVotes(clock(), hands, 9_999)).toBe(2);
  expect(countedVotes(clock(), hands, 10_000)).toBe(0);
  expect(countedVotes(clock(), hands, 11_000)).toBe(1);
  expect(countedVotes(clock(), hands, 12_999)).toBe(1);
  expect(countedVotes(clock(), hands, 13_000)).toBe(2);
});
