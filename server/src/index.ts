import { openDb } from "./db.ts";
import { startServer } from "./server.ts";

startServer(
  await openDb(process.env.DATABASE_URL, process.env.PGLITE_DIR),
  Number(process.env.SERVER_PORT || process.env.PORT || 8080),
  process.env.WS_PATH || "/ws/",
);
