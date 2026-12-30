import { TRPCError } from "@trpc/server";
import { and, eq, inArray } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Clock } from "./clock.ts";
import { isTraveler } from "./data.ts";
import type { Db } from "./db.ts";
import {
  games,
  infoCards,
  nominations,
  notes,
  prompts,
  reminders,
  seats,
  votes,
} from "./schema.ts";

type Nomination = typeof nominations.$inferSelect;

export async function findGame(db: Db, code: string, lock = false) {
  const query = db.select().from(games).where(eq(games.code, code));
  const [game] = await (lock ? query.for("update") : query);
  if (!game) throw new TRPCError({ code: "NOT_FOUND" });
  return game;
}

export function orderedSeats(db: Db, gameId: number) {
  return db
    .select()
    .from(seats)
    .where(eq(seats.gameId, gameId))
    .orderBy(seats.position);
}

export async function openNomination(db: Db, gameId: number) {
  const [nomination] = await db
    .select()
    .from(nominations)
    .where(
      and(
        eq(nominations.gameId, gameId),
        inArray(nominations.status, ["pending", "voting"]),
      ),
    );
  return nomination;
}

export function clockOf(
  nomination: Nomination,
  ids: number[],
  speed: number,
): Clock {
  return {
    seats: ids.length,
    nominee: ids.indexOf(nomination.nomineeSeatId),
    startedAt: nomination.startedAt?.getTime() ?? null,
    pausedAt: nomination.pausedAt?.getTime() ?? null,
    speed,
  };
}

export function majority(
  kind: Nomination["kind"],
  seatRows: { dead: boolean }[],
) {
  const voters =
    kind === "exile" ? seatRows : seatRows.filter(({ dead }) => !dead);
  return Math.ceil(voters.length / 2);
}

export async function handsUp(db: Db, nominationId: number) {
  const rows = await db
    .select({ seatId: votes.seatId })
    .from(votes)
    .where(and(eq(votes.nominationId, nominationId), eq(votes.handUp, true)))
    .orderBy(votes.seatId);
  return rows.map(({ seatId }) => seatId);
}

const timed = <T extends { createdAt: Date }>({ createdAt, ...row }: T) => ({
  ...row,
  createdAt: createdAt.getTime(),
});

async function voteHistory(db: Db, gameId: number) {
  const nominator = alias(seats, "nominator");
  const nominee = alias(seats, "nominee");
  const closed = await db
    .select({
      id: nominations.id,
      createdAt: nominations.createdAt,
      nominatorSeatId: nominations.nominatorSeatId,
      nominator: nominator.name,
      nomineeSeatId: nominations.nomineeSeatId,
      nominee: nominee.name,
      kind: nominations.kind,
      majority: nominations.majority,
    })
    .from(nominations)
    .innerJoin(nominator, eq(nominator.id, nominations.nominatorSeatId))
    .innerJoin(nominee, eq(nominee.id, nominations.nomineeSeatId))
    .where(
      and(eq(nominations.gameId, gameId), eq(nominations.status, "closed")),
    )
    .orderBy(nominations.id);
  const hands = await db
    .select({ nominationId: votes.nominationId, name: seats.name })
    .from(votes)
    .innerJoin(seats, eq(seats.id, votes.seatId))
    .where(
      and(
        inArray(
          votes.nominationId,
          closed.map(({ id }) => id),
        ),
        eq(votes.handUp, true),
      ),
    )
    .orderBy(seats.position);
  return closed.map((entry) => {
    const voters = hands
      .filter(({ nominationId }) => nominationId === entry.id)
      .map(({ name }) => name);
    return { ...timed(entry), yes: voters.length, voters };
  });
}

async function seatItems(db: Db, ids: number[]) {
  const promptRows = await db
    .select()
    .from(prompts)
    .where(inArray(prompts.seatId, ids))
    .orderBy(prompts.id);
  const cardRows = await db
    .select()
    .from(infoCards)
    .where(inArray(infoCards.seatId, ids))
    .orderBy(infoCards.id);
  return { prompts: promptRows.map(timed), infoCards: cardRows.map(timed) };
}

const publicSeat = (seat: typeof seats.$inferSelect) => ({
  id: seat.id,
  position: seat.position,
  name: seat.name,
  pronouns: seat.pronouns,
  dead: seat.dead,
  ghostVoteUsed: seat.ghostVoteUsed,
  claimed: seat.playerId !== null,
});

export async function view(
  db: Db,
  code: string,
  playerId: string,
  watching: Set<string>,
) {
  const game = await findGame(db, code);
  const seatRows = await orderedSeats(db, game.id);
  const ids = seatRows.map(({ id }) => id);
  const storyteller = game.storytellerId === playerId;
  const nomination = await openNomination(db, game.id);
  const shared = {
    code: game.code,
    edition: game.edition,
    script: game.script,
    fabled: game.fabled,
    otherPlayers: [...watching].filter(
      (id) => id !== playerId && id !== game.storytellerId,
    ).length,
    phase: game.phase,
    day: game.day,
    winner: game.winner,
    revealed: game.revealed,
    voteSpeedMs: game.voteSpeedMs,
    voteHistoryVisible: game.voteHistoryVisible,
    markedSeatId: game.markedSeatId,
    nomination: nomination
      ? {
          id: nomination.id,
          nominatorSeatId: nomination.nominatorSeatId,
          nomineeSeatId: nomination.nomineeSeatId,
          kind: nomination.kind,
          status: nomination.status,
          majority: majority(nomination.kind, seatRows),
          clock: clockOf(nomination, ids, game.voteSpeedMs),
          handsUp: await handsUp(db, nomination.id),
        }
      : null,
    voteHistory:
      storyteller || game.voteHistoryVisible
        ? await voteHistory(db, game.id)
        : [],
    now: Date.now(),
  };
  if (storyteller) {
    const reminderRows = await db
      .select()
      .from(reminders)
      .where(inArray(reminders.seatId, ids))
      .orderBy(reminders.id);
    return {
      audience: "storyteller" as const,
      ...shared,
      bluffs: game.bluffs,
      seats: seatRows.map((seat) => ({
        ...publicSeat(seat),
        role: seat.role,
        shownRole: seat.shownRole,
        deliveredRole: seat.deliveredRole,
        reminders: reminderRows.filter(({ seatId }) => seatId === seat.id),
      })),
      ...(await seatItems(db, ids)),
    };
  }
  const playerSeats = seatRows.map((seat) => ({
    ...publicSeat(seat),
    role:
      game.revealed || isTraveler(seat.role, game.script) ? seat.role : null,
    shownRole: game.revealed ? seat.shownRole : null,
  }));
  const own = seatRows.find((seat) => seat.playerId === playerId);
  if (!own) {
    return { audience: "spectator" as const, ...shared, seats: playerSeats };
  }
  return {
    audience: "player" as const,
    ...shared,
    seats: playerSeats,
    seatId: own.id,
    deliveredRole: own.deliveredRole,
    notes: await db
      .select()
      .from(notes)
      .where(eq(notes.ownerSeatId, own.id))
      .orderBy(notes.id),
    ...(await seatItems(db, [own.id])),
  };
}
