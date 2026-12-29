import { createServer } from "node:http";
import { applyWSSHandler } from "@trpc/server/adapters/ws";
import { WebSocketServer } from "ws";
import { z } from "zod";
import type { Db } from "./db.ts";
import { appRouter } from "./router.ts";

const connectionParams = z.object({ playerId: z.string().min(1) });

export function startServer(db: Db, port: number, path: string) {
  const server = createServer();
  applyWSSHandler({
    wss: new WebSocketServer({ server, path }),
    router: appRouter,
    createContext: ({ info }) => ({
      db,
      playerId: connectionParams.parse(info.connectionParams).playerId,
    }),
    onError: ({ error }) => console.error(error),
  });
  return server.listen(port);
}
