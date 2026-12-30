import { randomBytes, randomInt } from "node:crypto";
import { EventEmitter, on } from "node:events";
import { initTRPC, TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import {
  bluffs,
  editionIds,
  isTraveler,
  script,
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
        ctx: { db, game: await findGame(db, input.code) },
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

const seatInput = z.object({ seatId: z.int() });
const reminderInput = z.object({ role: z.string(), name: z.string() });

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

async function clearExtras({ db, game }: GameContext) {
  await db
    .update(games)
    .set({ fabled: [], bluffs: [null, null, null] })
    .where(eq(games.id, game.id));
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
        .returning({ code: games.code, storytellerId: games.storytellerId });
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
            yield await view(ctx.db, input.code, ctx.playerId, watching.size);
            await changed.next();
          }
        } finally {
          watchers.delete(watcher);
          changes.emit(input.code);
        }
      }),
    update: storytellerProcedure
      .input(
        z.object({
          set: z
            .object({
              edition: z.enum(editionIds),
              fabled: z.array(z.string()),
              bluffs,
            })
            .partial(),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        await ctx.db
          .update(games)
          .set(input.set.edition ? { script: null, ...input.set } : input.set)
          .where(eq(games.id, ctx.game.id));
      }),
    setScript: storytellerProcedure
      .input(z.object({ script: scriptJson }))
      .mutation(async ({ ctx, input }) => {
        const { script, unknown } = input.script;
        const fabled = script.roles
          .map((role) => (typeof role === "string" ? role : role.id))
          .filter((role) => teamOf(role, script) === "fabled");
        await ctx.db
          .update(games)
          .set({
            edition: "custom",
            script,
            fabled: fabled.length ? fabled : undefined,
          })
          .where(eq(games.id, ctx.game.id));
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
        .where(eq(seats.gameId, ctx.game.id));
    }),
    importState: storytellerProcedure
      .input(
        z.object({
          state: z.object({
            edition: z.enum([...editionIds, "custom"]),
            script: script.nullable(),
            fabled: z.array(z.string()),
            bluffs,
            seats: z.array(
              z.object({
                name: z.string(),
                pronouns: z.string(),
                role: z.string().nullable(),
                shownRole: z.string().nullable(),
                dead: z.boolean(),
                ghostVoteUsed: z.boolean(),
                reminders: z.array(reminderInput),
              }),
            ),
          }),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const { seats: seatList, ...game } = input.state;
        await ctx.db.update(games).set(game).where(eq(games.id, ctx.game.id));
        await ctx.db.delete(seats).where(eq(seats.gameId, ctx.game.id));
        for (const [
          position,
          { reminders: list, ...seat },
        ] of seatList.entries()) {
          const [{ id }] = await ctx.db
            .insert(seats)
            .values({ ...seat, gameId: ctx.game.id, position })
            .returning({ id: seats.id });
          if (list.length) {
            await ctx.db
              .insert(reminders)
              .values(list.map((reminder) => ({ ...reminder, seatId: id })));
          }
        }
      }),
  }),
  seat: t.router({
    add: storytellerProcedure
      .input(z.object({ name: z.string() }))
      .mutation(async ({ ctx, input }) => {
        const position = (await seatIds(ctx)).length;
        if (position >= 20) throw new TRPCError({ code: "BAD_REQUEST" });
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
        .set({ playerId: null })
        .where(
          and(eq(seats.gameId, ctx.game.id), eq(seats.playerId, ctx.playerId)),
        );
      const claimed = await ctx.db
        .update(seats)
        .set({ playerId: ctx.playerId })
        .where(and(eq(seats.id, seat.id), isNull(seats.playerId)))
        .returning();
      if (!claimed.length) throw new TRPCError({ code: "CONFLICT" });
    }),
    vacate: gameProcedure.input(seatInput).mutation(async ({ ctx, input }) => {
      const seat = await ownSeat(ctx, input.seatId);
      await ctx.db
        .update(seats)
        .set({ playerId: null })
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
    setNotes: gameProcedure
      .input(
        z.object({
          notes: z.array(
            z.object({
              targetSeatId: z.int().nullable(),
              slot: z.int().min(0).max(2).nullable(),
              role: z.string(),
              name: z.string().nullable(),
            }),
          ),
        }),
      )
      .mutation(async ({ ctx, input }) => {
        const seat = (await orderedSeats(ctx.db, ctx.game.id)).find(
          ({ playerId }) => playerId === ctx.playerId,
        );
        if (!seat) throw new TRPCError({ code: "FORBIDDEN" });
        await ctx.db.delete(notes).where(eq(notes.ownerSeatId, seat.id));
        if (input.notes.length) {
          await ctx.db
            .insert(notes)
            .values(
              input.notes.map((note) => ({ ...note, ownerSeatId: seat.id })),
            );
        }
      }),
  }),
  reminder: t.router({
    add: storytellerProcedure
      .input(seatInput)
      .input(reminderInput)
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
