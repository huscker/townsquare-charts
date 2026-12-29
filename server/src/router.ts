import { randomBytes } from "node:crypto";
import { EventEmitter, on } from "node:events";
import { initTRPC, TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db.ts";
import { games } from "./schema.ts";

const t = initTRPC.context<{ db: Db; playerId: string }>().create();
const changes = new EventEmitter();

async function findGame(db: Db, code: string) {
  const [game] = await db
    .select({ code: games.code, createdAt: games.createdAt })
    .from(games)
    .where(eq(games.code, code));
  if (!game) throw new TRPCError({ code: "NOT_FOUND" });
  return game;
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
        const changed = on(changes, input.code, { signal });
        while (true) {
          yield await findGame(ctx.db, input.code);
          await changed.next();
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
