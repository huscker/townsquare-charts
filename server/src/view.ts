import { TRPCError } from "@trpc/server";
import { eq, inArray } from "drizzle-orm";
import { isTraveler } from "./data.ts";
import type { Db } from "./db.ts";
import { games, notes, reminders, seats } from "./schema.ts";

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
  const shared = {
    code: game.code,
    edition: game.edition,
    script: game.script,
    fabled: game.fabled,
    otherPlayers: [...watching].filter(
      (id) => id !== playerId && id !== game.storytellerId,
    ).length,
  };
  if (game.storytellerId === playerId) {
    const reminderRows = await db
      .select()
      .from(reminders)
      .where(
        inArray(
          reminders.seatId,
          seatRows.map(({ id }) => id),
        ),
      )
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
    };
  }
  const playerSeats = seatRows.map((seat) => ({
    ...publicSeat(seat),
    role: isTraveler(seat.role, game.script) ? seat.role : null,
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
  };
}
