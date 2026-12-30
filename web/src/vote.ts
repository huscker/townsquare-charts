import { type Clock, isLocked, lockedCount } from "../../server/src/clock.ts";

export function hasStarted(clock: Clock, now: number) {
  return clock.startedAt !== null && (clock.pausedAt ?? now) >= clock.startedAt;
}

export function isCountingDown(clock: Clock, now: number) {
  return (
    clock.startedAt !== null && clock.pausedAt === null && now < clock.startedAt
  );
}

export function handPosition(clock: Clock, now: number) {
  if (!hasStarted(clock, now)) return clock.nominee;
  return clock.nominee + Math.min(lockedCount(clock, now) + 1, clock.seats);
}

export function countedVotes(clock: Clock, hands: number[], now: number) {
  if (!hasStarted(clock, now)) return hands.length;
  return hands.filter((seat) => isLocked(clock, seat, now)).length;
}
