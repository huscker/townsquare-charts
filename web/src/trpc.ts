import { createTRPCClient, createWSClient, wsLink } from "@trpc/client";
import { useStorage } from "@vueuse/core";
import type { AppRouter } from "../../server/src/router.ts";

export const playerId = useStorage(
  "playerId",
  crypto.randomUUID(),
  localStorage,
  { flush: "sync" },
);

export const trpc = createTRPCClient<AppRouter>({
  links: [
    wsLink({
      client: createWSClient({
        url:
          window.RUNTIME_CONFIG?.wsUrl ||
          `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/`,
        connectionParams: { playerId: playerId.value },
      }),
    }),
  ],
});
