import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { createTRPCClient, createWSClient, wsLink } from "@trpc/client";
import { expect, test } from "vitest";
import { openDb } from "./db.ts";
import type { AppRouter } from "./router.ts";
import { startServer } from "./server.ts";

test("creates a game and watches it over the WebSocket", async () => {
  const server = startServer(await openDb(), 0, "/ws/");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  const client = createWSClient({
    url: `ws://localhost:${port}/ws/`,
    connectionParams: { playerId: "storyteller" },
  });
  const trpc = createTRPCClient<AppRouter>({ links: [wsLink({ client })] });

  const created = await trpc.game.create.mutate();
  expect(created.storytellerId).toBe("storyteller");

  const watched = trpc.game.watch.subscribe({ code: created.code });
  expect((await watched.next()).value).toEqual({
    code: created.code,
    createdAt: expect.any(String),
  });

  await client.close();
  server.close();
});
