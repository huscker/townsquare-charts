export type Clock = {
  seats: number;
  nominee: number;
  startedAt: number | null;
  pausedAt: number | null;
  speed: number;
};

export function lockedCount(
  { seats, startedAt, pausedAt, speed }: Clock,
  now: number,
) {
  if (startedAt === null) return 0;
  const elapsed = (pausedAt ?? now) - startedAt;
  return Math.min(seats, Math.max(0, Math.floor(elapsed / speed)));
}

export function isLocked(clock: Clock, seat: number, now: number) {
  const order = (seat - clock.nominee - 1 + clock.seats) % clock.seats;
  return order < lockedCount(clock, now);
}

export function isComplete(clock: Clock, now: number) {
  return lockedCount(clock, now) === clock.seats;
}
