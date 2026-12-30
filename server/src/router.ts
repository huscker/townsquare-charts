import { randomBytes, randomInt } from "node:crypto";
import { EventEmitter, on } from "node:events";
import { initTRPC, TRPCError } from "@trpc/server";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  sql,
} from "drizzle-orm";
import { z } from "zod";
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
import { games, notes, reminders, seats } from "./schema.ts";
import { findGame, orderedSeats, view } from "./view.ts";

const t = initTRPC.context<{ db: Db; playerId: string }>().create();
const changes = new EventEmitter().setMaxListeners(0);
const watchers = new Set<{ code: string; playerId: string }>();

type GameContext = {
  db: Db;
  playerId: string;
  game: typeof games.$inferSelect;
};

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

const storytellerProcedure = gameProcedure.use(({ ctx, next }) => {
  if (ctx.game.storytellerId !== ctx.playerId) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return next();
});

const noteProcedure = gameProcedure.use(async ({ ctx, next }) => {
  const [seat] = await ctx.db
    .select({ id: seats.id })
    .from(seats)
    .where(
      and(eq(seats.gameId, ctx.game.id), eq(seats.playerId, ctx.playerId)),
    );
  if (!seat) throw new TRPCError({ code: "FORBIDDEN" });
  return next({ ctx: { owner: seat.id } });
});

const seatInput = z.object({ seatId: z.int() });
const roleInput = z.object({ role: z.string().nullable() });
const slotInput = z.object({ index: z.int().min(0).max(2) });

const occupant = (playerId: string | null) => ({
  playerId,
  deliveredRole: null,
});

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
  if (
    seat.playerId !== ctx.playerId &&
    ctx.game.storytellerId !== ctx.playerId
  ) {
    throw new TRPCError({ code: "FORBIDDEN" });
  }
  return seat;
}

async function seatIds({ db, game }: GameContext) {
  return (await orderedSeats(db, game.id)).map(({ id }) => id);
}

function reminderInGame({ db, game }: GameContext) {
  return inArray(
    reminders.seatId,
    db.select({ id: seats.id }).from(seats).where(eq(seats.gameId, game.id)),
  );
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
      .input(z.object({ edition: z.enum(editionIds) }))
      .mutation(async ({ ctx, input }) => {
        await updateGame(ctx, { edition: input.edition, script: null });
      }),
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
    sendCharacters: storytellerProcedure.mutation(async ({ ctx }) => {
      await ctx.db
        .update(seats)
        .set({
          deliveredRole: sql`coalesce(${seats.shownRole}, ${seats.role})`,
        })
        .where(and(eq(seats.gameId, ctx.game.id), isNotNull(seats.playerId)));
    }),
    importState: storytellerProcedure
      .input(z.object({ state: gameState }))
      .mutation(async ({ ctx, input }) => {
        const { seats: seatList, ...game } = input.state;
        await updateGame(ctx, game);
        const ids = await seatIds(ctx);
        await ctx.db
          .delete(seats)
          .where(inArray(seats.id, ids.slice(seatList.length)));
        await ctx.db.delete(reminders).where(reminderInGame(ctx));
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
  }),
  seat: t.router({
    add: storytellerProcedure
      .input(z.object({ name: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const position = (await seatIds(ctx)).length;
        if (position >= maxSeats) throw new TRPCError({ code: "BAD_REQUEST" });
        await ctx.db
          .insert(seats)
          .values({ gameId: ctx.game.id, name: input.name, position });
      }),
    remove: storytellerProcedure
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
    move: storytellerProcedure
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
    swap: storytellerProcedure
      .input(seatInput)
      .input(z.object({ otherSeatId: z.int() }))
      .mutation(async ({ ctx, input }) => {
        const ids = await seatIds(ctx);
        const a = seatIndex(ids, input.seatId);
        const b = seatIndex(ids, input.otherSeatId);
        [ids[a], ids[b]] = [ids[b], ids[a]];
        await reorder(ctx, ids);
      }),
    randomize: storytellerProcedure.mutation(async ({ ctx }) =>
      reorder(ctx, shuffle(await seatIds(ctx))),
    ),
    removeAll: storytellerProcedure.mutation(async ({ ctx }) => {
      await ctx.db.delete(seats).where(eq(seats.gameId, ctx.game.id));
      await clearExtras(ctx);
    }),
    clearRoles: storytellerProcedure.mutation(async ({ ctx }) => {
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
      await ctx.db.delete(reminders).where(reminderInGame(ctx));
      await clearExtras(ctx);
    }),
    claim: gameProcedure.input(seatInput).mutation(async ({ ctx, input }) => {
      const seat = await findSeat(ctx, input.seatId);
      await ctx.db
        .update(seats)
        .set(occupant(null))
        .where(
          and(eq(seats.gameId, ctx.game.id), eq(seats.playerId, ctx.playerId)),
        );
      const claimed = await ctx.db
        .update(seats)
        .set(occupant(ctx.playerId))
        .where(and(eq(seats.id, seat.id), isNull(seats.playerId)))
        .returning();
      if (!claimed.length) throw new TRPCError({ code: "CONFLICT" });
    }),
    vacate: gameProcedure.input(seatInput).mutation(async ({ ctx, input }) => {
      const seat = await ownSeat(ctx, input.seatId);
      await ctx.db
        .update(seats)
        .set(occupant(null))
        .where(eq(seats.id, seat.id));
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
      .input(z.object({ id: z.int() }))
      .mutation(async ({ ctx, input }) => {
        const removed = await ctx.db
          .delete(notes)
          .where(and(eq(notes.id, input.id), eq(notes.ownerSeatId, ctx.owner)))
          .returning();
        if (!removed.length) throw new TRPCError({ code: "NOT_FOUND" });
      }),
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
      .input(z.object({ id: z.int() }))
      .mutation(async ({ ctx, input }) => {
        const removed = await ctx.db
          .delete(reminders)
          .where(and(eq(reminders.id, input.id), reminderInGame(ctx)))
          .returning();
        if (!removed.length) throw new TRPCError({ code: "NOT_FOUND" });
      }),
  }),
});

export type AppRouter = typeof appRouter;
