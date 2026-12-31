import { randomBytes, randomInt } from "node:crypto";
import { EventEmitter, on } from "node:events";
import { initTRPC, TRPCError } from "@trpc/server";
import {
  type AnyColumn,
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { z } from "zod";
import { isComplete, isLocked } from "./clock.ts";
import {
  type Bluffs,
  editionIds,
  gameState,
  isTraveler,
  maxSeats,
  reminder,
  scriptJson,
  teamOf,
} from "./data.ts";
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
import {
  clockOf,
  findGame,
  handsUp,
  majority,
  openNomination,
  orderedSeats,
  view,
} from "./view.ts";

const t = initTRPC.context<{ db: Db; playerId: string }>().create();
const changes = new EventEmitter().setMaxListeners(0);
const watchers = new Set<{ code: string; playerId: string }>();

type GameContext = {
  db: Db;
  playerId: string;
  game: typeof games.$inferSelect;
};

type Nomination = typeof nominations.$inferSelect;
type NominationChange = Partial<typeof nominations.$inferInsert>;

const gameProcedure = t.procedure
  .input(z.object({ code: z.string() }))
  .use(async ({ ctx, input, next }) => {
    const result = await ctx.db.transaction(async (db) => {
      const outcome = await next({
        ctx: { db, game: await findGame(db, input.code, true) },
      });
      if (!outcome.ok) throw outcome.error;
      return outcome;
    });
    changes.emit(input.code);
    return result;
  });

const isStoryteller = ({ game, playerId }: GameContext) =>
  game.storytellerId === playerId;

const storytellerProcedure = gameProcedure.use(({ ctx, next }) => {
  if (!isStoryteller(ctx)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

const seatingProcedure = storytellerProcedure.use(async ({ ctx, next }) => {
  if ((await openNomination(ctx.db, ctx.game.id))?.status === "voting") {
    throw new TRPCError({ code: "CONFLICT" });
  }
  return next();
});

const noteProcedure = gameProcedure.use(async ({ ctx, next }) =>
  next({ ctx: { owner: (await callerSeat(ctx)).id } }),
);

const seatInput = z.object({ seatId: z.int() });
const roleInput = z.object({ role: z.string().nullable() });
const slotInput = z.object({ index: z.int().min(0).max(2) });
const idInput = z.object({ id: z.int() });

async function findSeat({ db, game }: GameContext, seatId: number) {
  const [seat] = await db
    .select()
    .from(seats)
    .where(and(eq(seats.id, seatId), eq(seats.gameId, game.id)));
  if (!seat) throw new TRPCError({ code: "NOT_FOUND" });
  return seat;
}

async function ownSeat(ctx: GameContext, seatId: number) {
  const seat = await findSeat(ctx, seatId);
  if (seat.playerId !== ctx.playerId && !isStoryteller(ctx)) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return seat;
}

const seeProcedure = (table: typeof prompts | typeof infoCards) =>
  gameProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const seat = await callerSeat(ctx);
    const seen = await ctx.db
      .update(table)
      .set({ seen: true })
      .where(and(eq(table.id, input.id), eq(table.seatId, seat.id)))
      .returning({ id: table.id });
    if (!seen.length) throw new TRPCError({ code: "NOT_FOUND" });
  });

async function heldSeat({ db, game, playerId }: GameContext) {
  const [seat] = await db
    .select()
    .from(seats)
    .where(and(eq(seats.gameId, game.id), eq(seats.playerId, playerId)));
  return seat;
}

async function callerSeat(ctx: GameContext) {
  const seat = await heldSeat(ctx);
  if (!seat) throw new TRPCError({ code: "FORBIDDEN" });
  return seat;
}

async function changeOccupant(
  { db }: GameContext,
  seatId: number,
  playerId: string | null,
) {
  await db
    .update(seats)
    .set({ playerId, deliveredRole: null })
    .where(eq(seats.id, seatId));
  await db.delete(notes).where(eq(notes.ownerSeatId, seatId));
  await db.delete(prompts).where(eq(prompts.seatId, seatId));
  await db.delete(infoCards).where(eq(infoCards.seatId, seatId));
}

async function seatIds({ db, game }: GameContext) {
  return (await orderedSeats(db, game.id)).map(({ id }) => id);
}

function seatInGame({ db, game }: GameContext, column: AnyColumn) {
  return inArray(
    column,
    db.select({ id: seats.id }).from(seats).where(eq(seats.gameId, game.id)),
  );
}

async function removeOne(
  { db }: GameContext,
  table: PgTable,
  match: SQL | undefined,
  scope: SQL,
) {
  const removed = await db.delete(table).where(and(match, scope)).returning();
  if (!removed.length) throw new TRPCError({ code: "NOT_FOUND" });
}

async function updateGame(
  { db, game }: GameContext,
  values: Partial<typeof games.$inferInsert>,
) {
  await db.update(games).set(values).where(eq(games.id, game.id));
}

async function clearExtras(ctx: GameContext) {
  await updateGame(ctx, { fabled: [], bluffs: [null, null, null] });
}

async function clearRoles(ctx: GameContext) {
  await ctx.db
    .update(seats)
    .set({
      role: null,
      shownRole: null,
      deliveredRole: null,
      dead: false,
      ghostVoteUsed: false,
    })
    .where(eq(seats.gameId, ctx.game.id));
  await ctx.db.delete(reminders).where(seatInGame(ctx, reminders.seatId));
  await clearExtras(ctx);
}

async function deliverCharacters({ db, game }: GameContext) {
  await db
    .update(seats)
    .set({
      deliveredRole: sql`coalesce(${seats.shownRole}, ${seats.role})`,
    })
    .where(and(eq(seats.gameId, game.id), isNotNull(seats.playerId)));
}

function requirePhase(
  { game }: GameContext,
  ...phases: GameContext["game"]["phase"][]
) {
  if (!phases.includes(game.phase)) throw new TRPCError({ code: "CONFLICT" });
}

async function changePhase(
  ctx: GameContext,
  values: Partial<typeof games.$inferInsert>,
) {
  const open = await openNomination(ctx.db, ctx.game.id);
  if (open) await updateNomination(ctx, open.id, { status: "rejected" });
  await updateGame(ctx, values);
}

async function findNomination(
  { db, game }: GameContext,
  id: number,
  statuses: Nomination["status"][],
) {
  const [nomination] = await db
    .select()
    .from(nominations)
    .where(and(eq(nominations.id, id), eq(nominations.gameId, game.id)));
  if (!nomination) throw new TRPCError({ code: "NOT_FOUND" });
  if (!statuses.includes(nomination.status)) {
    throw new TRPCError({ code: "CONFLICT" });
  }
  return nomination;
}

async function updateNomination(
  { db }: GameContext,
  id: number,
  values: NominationChange,
) {
  await db.update(nominations).set(values).where(eq(nominations.id, id));
}

const nominationChange = (
  statuses: Nomination["status"][],
  change: (nomination: Nomination) => NominationChange,
) =>
  storytellerProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const nomination = await findNomination(ctx, input.id, statuses);
    await updateNomination(ctx, nomination.id, change(nomination));
  });

async function replaceNote(
  { db, owner }: GameContext & { owner: number },
  match: SQL | undefined,
  note: Omit<typeof notes.$inferInsert, "ownerSeatId" | "role">,
  role: string | null,
) {
  await db.delete(notes).where(and(eq(notes.ownerSeatId, owner), match));
  if (role !== null) {
    await db.insert(notes).values({ ...note, ownerSeatId: owner, role });
  }
}

function seatIndex(ids: number[], seatId: number) {
  const index = ids.indexOf(seatId);
  if (index < 0) throw new TRPCError({ code: "NOT_FOUND" });
  return index;
}

async function reorder({ db }: GameContext, ids: number[]) {
  for (const [position, id] of ids.entries()) {
    await db.update(seats).set({ position }).where(eq(seats.id, id));
  }
}

function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export const appRouter = t.router({
  game: t.router({
    create: t.procedure.mutation(async ({ ctx }) => {
      const [game] = await ctx.db
        .insert(games)
        .values({
          code: randomBytes(4).toString("hex"),
          storytellerId: ctx.playerId,
        })
        .returning({ code: games.code });
      return game;
    }),
    watch: t.procedure
      .input(z.object({ code: z.string() }))
      .subscription(async function* ({ ctx, input, signal }) {
        const watcher = { code: input.code, playerId: ctx.playerId };
        watchers.add(watcher);
        changes.emit(input.code);
        const changed = on(changes, input.code, { signal });
        try {
          while (true) {
            const watching = new Set(
              [...watchers]
                .filter(({ code }) => code === input.code)
                .map(({ playerId }) => playerId),
            );
            yield await view(ctx.db, input.code, ctx.playerId, watching);
            await changed.next();
          }
        } finally {
          watchers.delete(watcher);
          changes.emit(input.code);
        }
      }),
    update: storytellerProcedure
      .input(
        z
          .object({
            edition: z.enum(editionIds),
            voteSpeedMs: z.int().min(500),
            voteHistoryVisible: z.boolean(),
          })
          .partial(),
      )
      .mutation(
        async ({
          ctx,
          input: { edition, voteSpeedMs, voteHistoryVisible },
        }) => {
          if (
            voteSpeedMs !== undefined &&
            (await openNomination(ctx.db, ctx.game.id))?.startedAt
          ) {
            throw new TRPCError({ code: "CONFLICT" });
          }
          const set = { edition, voteSpeedMs, voteHistoryVisible };
          await updateGame(
            ctx,
            edition === undefined ? set : { script: null, ...set },
          );
        },
      ),
    setBluff: storytellerProcedure
      .input(slotInput)
      .input(roleInput)
      .mutation(async ({ ctx, input }) => {
        const bluffs: Bluffs = [...ctx.game.bluffs];
        bluffs[input.index] = input.role;
        await updateGame(ctx, { bluffs });
      }),
    addFabled: storytellerProcedure
      .input(z.object({ role: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await updateGame(ctx, {
          fabled: [...new Set([...ctx.game.fabled, input.role])],
        });
      }),
    removeFabled: storytellerProcedure
      .input(z.object({ role: z.string() }))
      .mutation(async ({ ctx, input }) => {
        await updateGame(ctx, {
          fabled: ctx.game.fabled.filter((role) => role !== input.role),
        });
      }),
    setScript: storytellerProcedure
      .input(z.object({ script: scriptJson }))
      .mutation(async ({ ctx, input }) => {
        const { script, unknown } = input.script;
        const fabled = script.roles
          .map((role) => (typeof role === "string" ? role : role.id))
          .filter((role) => teamOf(role, script) === "fabled");
        await updateGame(ctx, {
          edition: "custom",
          script,
          fabled: fabled.length ? fabled : undefined,
        });
        return { unknown };
      }),
    assignRoles: storytellerProcedure
      .input(z.object({ roles: z.array(z.string()) }))
      .mutation(async ({ ctx, input }) => {
        const targets = (await orderedSeats(ctx.db, ctx.game.id)).filter(
          ({ role }) => !isTraveler(role, ctx.game.script),
        );
        if (input.roles.length > targets.length) {
          throw new TRPCError({ code: "BAD_REQUEST" });
        }
        for (const [index, role] of shuffle(input.roles).entries()) {
          await ctx.db
            .update(seats)
            .set({ role, shownRole: null })
            .where(eq(seats.id, targets[index].id));
        }
      }),
    sendCharacters: storytellerProcedure.mutation(({ ctx }) =>
      deliverCharacters(ctx),
    ),
    importState: seatingProcedure
      .input(z.object({ state: gameState }))
      .mutation(async ({ ctx, input }) => {
        const { seats: seatList, ...game } = input.state;
        await updateGame(ctx, game);
        const ids = await seatIds(ctx);
        await ctx.db
          .delete(seats)
          .where(inArray(seats.id, ids.slice(seatList.length)));
        await ctx.db.delete(reminders).where(seatInGame(ctx, reminders.seatId));
        for (const [
          position,
          { reminders: list, ...seat },
        ] of seatList.entries()) {
          const [{ id }] =
            position < ids.length
              ? await ctx.db
                  .update(seats)
                  .set({ ...seat, position })
                  .where(eq(seats.id, ids[position]))
                  .returning({ id: seats.id })
              : await ctx.db
                  .insert(seats)
                  .values({ ...seat, gameId: ctx.game.id, position })
                  .returning({ id: seats.id });
          if (list.length) {
            await ctx.db
              .insert(reminders)
              .values(list.map((entry) => ({ ...entry, seatId: id })));
          }
        }
      }),
    start: storytellerProcedure.mutation(async ({ ctx }) => {
      requirePhase(ctx, "setup");
      await deliverCharacters(ctx);
      await changePhase(ctx, { phase: "night", day: 1 });
    }),
    nextPhase: storytellerProcedure.mutation(async ({ ctx }) => {
      requirePhase(ctx, "night", "day");
      await changePhase(
        ctx,
        ctx.game.phase === "night"
          ? { phase: "day", markedSeatId: null }
          : { phase: "night", day: ctx.game.day + 1 },
      );
    }),
    end: storytellerProcedure
      .input(z.object({ winner: z.enum(games.winner.enumValues) }))
      .mutation(async ({ ctx, input }) => {
        requirePhase(ctx, "night", "day");
        await changePhase(ctx, { phase: "ended", winner: input.winner });
      }),
    reveal: storytellerProcedure.mutation(async ({ ctx }) => {
      requirePhase(ctx, "ended");
      await updateGame(ctx, { revealed: true });
    }),
    newGame: storytellerProcedure.mutation(async ({ ctx }) => {
      await ctx.db
        .delete(nominations)
        .where(eq(nominations.gameId, ctx.game.id));
      await ctx.db.delete(prompts).where(seatInGame(ctx, prompts.seatId));
      await ctx.db.delete(infoCards).where(seatInGame(ctx, infoCards.seatId));
      await clearRoles(ctx);
      await updateGame(ctx, {
        phase: "setup",
        day: 0,
        winner: null,
        revealed: false,
        markedSeatId: null,
      });
    }),
    mark: storytellerProcedure
      .input(z.object({ seatId: z.int().nullable() }))
      .mutation(async ({ ctx, input }) => {
        await updateGame(ctx, {
          markedSeatId:
            input.seatId === null
              ? null
              : (await findSeat(ctx, input.seatId)).id,
        });
      }),
  }),
  seat: t.router({
    add: seatingProcedure
      .input(z.object({ name: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const position = (await seatIds(ctx)).length;
        if (position >= maxSeats) throw new TRPCError({ code: "BAD_REQUEST" });
        await ctx.db
          .insert(seats)
          .values({ gameId: ctx.game.id, name: input.name, position });
      }),
    remove: seatingProcedure
      .input(seatInput)
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db.delete(seats).where(eq(seats.id, seat.id));
        await reorder(ctx, await seatIds(ctx));
      }),
    update: storytellerProcedure
      .input(seatInput)
      .input(
        z.object({
          set: z
            .object({
              name: z.string(),
              role: z.string().nullable(),
              shownRole: z.string().nullable(),
              dead: z.boolean(),
              ghostVoteUsed: z.boolean(),
            })
            .partial(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db
          .update(seats)
          .set(
            input.set.role === undefined
              ? input.set
              : { shownRole: null, ...input.set },
          )
          .where(eq(seats.id, seat.id));
      }),
    move: seatingProcedure
      .input(seatInput)
      .input(z.object({ position: z.int().min(0) }))
      .mutation(async ({ ctx, input }) => {
        const ids = await seatIds(ctx);
        ids.splice(
          input.position,
          0,
          ...ids.splice(seatIndex(ids, input.seatId), 1),
        );
        await reorder(ctx, ids);
      }),
    swap: seatingProcedure
      .input(seatInput)
      .input(z.object({ otherSeatId: z.int() }))
      .mutation(async ({ ctx, input }) => {
        const ids = await seatIds(ctx);
        const a = seatIndex(ids, input.seatId);
        const b = seatIndex(ids, input.otherSeatId);
        [ids[a], ids[b]] = [ids[b], ids[a]];
        await reorder(ctx, ids);
      }),
    randomize: seatingProcedure.mutation(async ({ ctx }) =>
      reorder(ctx, shuffle(await seatIds(ctx))),
    ),
    removeAll: seatingProcedure.mutation(async ({ ctx }) => {
      await ctx.db.delete(seats).where(eq(seats.gameId, ctx.game.id));
      await clearExtras(ctx);
    }),
    clearRoles: storytellerProcedure.mutation(({ ctx }) => clearRoles(ctx)),
    claim: gameProcedure.input(seatInput).mutation(async ({ ctx, input }) => {
      const seat = await findSeat(ctx, input.seatId);
      if (seat.playerId === ctx.playerId) return;
      if (seat.playerId !== null) throw new TRPCError({ code: "CONFLICT" });
      const held = await heldSeat(ctx);
      if (held) await changeOccupant(ctx, held.id, null);
      await changeOccupant(ctx, seat.id, ctx.playerId);
    }),
    vacate: gameProcedure.input(seatInput).mutation(async ({ ctx, input }) => {
      const seat = await ownSeat(ctx, input.seatId);
      await changeOccupant(ctx, seat.id, null);
    }),
    setPronouns: gameProcedure
      .input(seatInput)
      .input(z.object({ pronouns: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const seat = await ownSeat(ctx, input.seatId);
        await ctx.db
          .update(seats)
          .set({ pronouns: input.pronouns })
          .where(eq(seats.id, seat.id));
      }),
  }),
  note: t.router({
    setGuess: noteProcedure
      .input(seatInput)
      .input(roleInput)
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await replaceNote(
          ctx,
          and(eq(notes.targetSeatId, seat.id), isNull(notes.name)),
          { targetSeatId: seat.id },
          input.role,
        );
      }),
    setSlot: noteProcedure
      .input(slotInput)
      .input(roleInput)
      .mutation(async ({ ctx, input }) => {
        await replaceNote(
          ctx,
          eq(notes.slot, input.index),
          { slot: input.index },
          input.role,
        );
      }),
    addReminder: noteProcedure
      .input(seatInput)
      .input(reminder)
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db.insert(notes).values({
          ownerSeatId: ctx.owner,
          targetSeatId: seat.id,
          role: input.role,
          name: input.name,
        });
      }),
    removeReminder: noteProcedure
      .input(idInput)
      .mutation(({ ctx, input }) =>
        removeOne(
          ctx,
          notes,
          eq(notes.id, input.id),
          eq(notes.ownerSeatId, ctx.owner),
        ),
      ),
    clear: noteProcedure.mutation(async ({ ctx }) => {
      await ctx.db.delete(notes).where(eq(notes.ownerSeatId, ctx.owner));
    }),
  }),
  reminder: t.router({
    add: storytellerProcedure
      .input(seatInput)
      .input(reminder)
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db
          .insert(reminders)
          .values({ seatId: seat.id, role: input.role, name: input.name });
      }),
    remove: storytellerProcedure
      .input(idInput)
      .mutation(({ ctx, input }) =>
        removeOne(
          ctx,
          reminders,
          eq(reminders.id, input.id),
          seatInGame(ctx, reminders.seatId),
        ),
      ),
  }),
  nomination: t.router({
    create: gameProcedure
      .input(
        z.object({
          nominatorSeatId: z.int().optional(),
          nomineeSeatId: z.int(),
        }),
      )
      .mutation(async ({ ctx, input: { nominatorSeatId, nomineeSeatId } }) => {
        const byPlayer = nominatorSeatId === undefined;
        if (!byPlayer && !isStoryteller(ctx)) {
          throw new TRPCError({ code: "FORBIDDEN" });
        }
        const nominator = byPlayer
          ? await callerSeat(ctx)
          : await findSeat(ctx, nominatorSeatId);
        requirePhase(ctx, "day");
        if (await openNomination(ctx.db, ctx.game.id)) {
          throw new TRPCError({ code: "CONFLICT" });
        }
        const nominee = await findSeat(ctx, nomineeSeatId);
        const kind = isTraveler(nominee.role, ctx.game.script)
          ? "exile"
          : "execution";
        if (byPlayer) {
          if (kind === "execution" && nominator.dead) {
            throw new TRPCError({ code: "FORBIDDEN" });
          }
          const [repeat] = await ctx.db
            .select({ id: nominations.id })
            .from(nominations)
            .where(
              and(
                eq(nominations.gameId, ctx.game.id),
                eq(nominations.day, ctx.game.day),
                ne(nominations.status, "rejected"),
                or(
                  eq(nominations.nomineeSeatId, nominee.id),
                  kind === "execution"
                    ? and(
                        eq(nominations.nominatorSeatId, nominator.id),
                        eq(nominations.kind, "execution"),
                      )
                    : undefined,
                ),
              ),
            );
          if (repeat) throw new TRPCError({ code: "CONFLICT" });
        }
        await ctx.db.insert(nominations).values({
          gameId: ctx.game.id,
          day: ctx.game.day,
          nominatorSeatId: nominator.id,
          nomineeSeatId: nominee.id,
          kind,
          status: byPlayer ? "pending" : "voting",
        });
      }),
    open: nominationChange(["pending"], () => ({ status: "voting" })),
    reject: nominationChange(["pending", "voting"], () => ({
      status: "rejected",
    })),
    countdown: nominationChange(["voting"], () => ({
      startedAt: new Date(Date.now() + 4000),
      pausedAt: null,
    })),
    startClock: nominationChange(["voting"], () => ({
      startedAt: new Date(),
      pausedAt: null,
    })),
    pause: nominationChange(["voting"], ({ startedAt, pausedAt }) => {
      if (!startedAt || pausedAt) throw new TRPCError({ code: "CONFLICT" });
      return { pausedAt: new Date() };
    }),
    resume: nominationChange(["voting"], ({ startedAt, pausedAt }) => {
      if (!startedAt || !pausedAt) throw new TRPCError({ code: "CONFLICT" });
      return {
        startedAt: new Date(
          startedAt.getTime() + Date.now() - pausedAt.getTime(),
        ),
        pausedAt: null,
      };
    }),
    resetClock: nominationChange(["voting"], () => ({
      startedAt: null,
      pausedAt: null,
    })),
    close: storytellerProcedure
      .input(idInput)
      .mutation(async ({ ctx, input }) => {
        const nomination = await findNomination(ctx, input.id, ["voting"]);
        const seatRows = await orderedSeats(ctx.db, ctx.game.id);
        const clock = clockOf(
          nomination,
          seatRows.map(({ id }) => id),
          ctx.game.voteSpeedMs,
        );
        if (!isComplete(clock, Date.now())) {
          await updateNomination(ctx, nomination.id, { status: "rejected" });
          return;
        }
        const needed = majority(nomination.kind, seatRows);
        const hands = await handsUp(ctx.db, nomination.id);
        const yes = hands.length;
        if (nomination.kind === "execution" && yes) {
          await ctx.db
            .update(seats)
            .set({ ghostVoteUsed: true })
            .where(and(inArray(seats.id, hands), eq(seats.dead, true)));
        }
        if (nomination.kind === "execution" && yes >= needed) {
          const tally = count(votes.seatId);
          const [best] = await ctx.db
            .select({ yes: tally })
            .from(nominations)
            .leftJoin(
              votes,
              and(
                eq(votes.nominationId, nominations.id),
                eq(votes.handUp, true),
              ),
            )
            .where(
              and(
                eq(nominations.gameId, ctx.game.id),
                eq(nominations.day, nomination.day),
                eq(nominations.kind, "execution"),
                eq(nominations.status, "closed"),
              ),
            )
            .groupBy(nominations.id)
            .having(gte(tally, nominations.majority))
            .orderBy(desc(tally))
            .limit(1);
          if (!best || yes > best.yes) {
            await updateGame(ctx, { markedSeatId: nomination.nomineeSeatId });
          } else if (yes === best.yes) {
            await updateGame(ctx, { markedSeatId: null });
          }
        }
        await updateNomination(ctx, nomination.id, {
          status: "closed",
          majority: needed,
        });
      }),
    clearHistory: storytellerProcedure.mutation(async ({ ctx }) => {
      await ctx.db
        .delete(nominations)
        .where(
          and(
            eq(nominations.gameId, ctx.game.id),
            inArray(nominations.status, ["closed", "rejected"]),
          ),
        );
    }),
  }),
  vote: t.router({
    set: gameProcedure
      .input(
        z.object({
          nominationId: z.int(),
          seatId: z.int(),
          handUp: z.boolean(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const seat = await ownSeat(ctx, input.seatId);
        const nomination = await findNomination(ctx, input.nominationId, [
          "voting",
        ]);
        if (!isStoryteller(ctx)) {
          const ids = await seatIds(ctx);
          const clock = clockOf(nomination, ids, ctx.game.voteSpeedMs);
          if (
            isLocked(clock, seatIndex(ids, seat.id), Date.now()) ||
            (nomination.kind === "execution" && seat.dead && seat.ghostVoteUsed)
          ) {
            throw new TRPCError({ code: "FORBIDDEN" });
          }
        }
        await ctx.db
          .insert(votes)
          .values({
            nominationId: nomination.id,
            seatId: seat.id,
            handUp: input.handUp,
          })
          .onConflictDoUpdate({
            target: [votes.nominationId, votes.seatId],
            set: { handUp: input.handUp },
          });
      }),
  }),
  prompt: t.router({
    create: storytellerProcedure
      .input(seatInput)
      .input(
        z.object({
          kind: z.enum(prompts.kind.enumValues),
          count: z.int().min(1).max(3),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db
          .insert(prompts)
          .values({ seatId: seat.id, kind: input.kind, count: input.count });
      }),
    cancel: storytellerProcedure
      .input(idInput)
      .mutation(({ ctx, input }) =>
        removeOne(
          ctx,
          prompts,
          and(
            eq(prompts.id, input.id),
            isNull(prompts.seatIds),
            isNull(prompts.roles),
          ),
          seatInGame(ctx, prompts.seatId),
        ),
      ),
    see: seeProcedure(prompts),
    answer: gameProcedure
      .input(idInput)
      .input(
        z.union([
          z.object({ seatIds: z.array(z.int()) }),
          z.object({ roles: z.array(z.string()) }),
        ]),
      )
      .mutation(async ({ ctx, input }) => {
        const [prompt] = await ctx.db
          .select()
          .from(prompts)
          .where(
            and(eq(prompts.id, input.id), seatInGame(ctx, prompts.seatId)),
          );
        if (!prompt) throw new TRPCError({ code: "NOT_FOUND" });
        await ownSeat(ctx, prompt.seatId);
        if (!isStoryteller(ctx) && (prompt.seatIds || prompt.roles)) {
          throw new TRPCError({ code: "CONFLICT" });
        }
        const ids = await seatIds(ctx);
        const items: (number | string)[] =
          "seatIds" in input ? input.seatIds : input.roles;
        const known =
          "seatIds" in input
            ? prompt.kind === "players" &&
              input.seatIds.every((id) => ids.includes(id))
            : prompt.kind === "characters" &&
              input.roles.every(
                (role) => teamOf(role, ctx.game.script) !== undefined,
              );
        if (
          !known ||
          items.length !== prompt.count ||
          new Set(items).size !== items.length
        ) {
          throw new TRPCError({ code: "BAD_REQUEST" });
        }
        await ctx.db
          .update(prompts)
          .set(
            "seatIds" in input
              ? { seatIds: input.seatIds }
              : { roles: input.roles },
          )
          .where(eq(prompts.id, prompt.id));
      }),
  }),
  infoCard: t.router({
    create: storytellerProcedure
      .input(seatInput)
      .input(
        z
          .object({
            text: z.string().min(1),
            seatIds: z.array(z.int()).min(1),
            roles: z.array(z.string()).min(1),
            number: z.int(),
            yes: z.boolean(),
          })
          .partial()
          .refine((card) =>
            Object.values(card).some((part) => part !== undefined),
          ),
      )
      .mutation(async ({ ctx, input }) => {
        const seat = await findSeat(ctx, input.seatId);
        await ctx.db.insert(infoCards).values({
          seatId: seat.id,
          text: input.text,
          seatIds: input.seatIds,
          roles: input.roles,
          number: input.number,
          yes: input.yes,
        });
      }),
    see: seeProcedure(infoCards),
  }),
});

export type AppRouter = typeof appRouter;
