import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createTRPCClient, createWSClient, wsLink } from "@trpc/client";
import type { AppRouter } from "../../server/src/router.ts";
import type { view } from "../../server/src/view.ts";
import type { Log } from "./tools.ts";

export type View = Awaited<ReturnType<typeof view>>;

const root = new URL("../../", import.meta.url).pathname;
const vite = `${root}node_modules/vite/bin/vite.js`;

function start(args: string[], cwd: string, env: NodeJS.ProcessEnv, log: Log) {
  const child = spawn("node", args, {
    cwd,
    env,
    stdio: ["ignore", "ignore", "pipe"],
  });
  child.stderr.on("data", (chunk) =>
    log({ type: "process", command: args.join(" "), text: String(chunk) }),
  );
  return child;
}

const finished = (child: ChildProcess) =>
  new Promise<void>((resolve, reject) =>
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${child.spawnargs.join(" ")} exited with ${code}`)),
    ),
  );

async function ready(url: string) {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (
      await fetch(url).then(
        ({ ok }) => ok,
        () => false,
      )
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`${url} did not start`);
}

export async function startSite(dataDir: string, log: Log) {
  const server = start(
    ["server/src/index.ts"],
    root,
    { ...process.env, PGLITE_DIR: dataDir },
    log,
  );
  await finished(start([vite, "build"], `${root}web`, process.env, log));
  const preview = start(
    [vite, "preview", "--strictPort"],
    `${root}web`,
    process.env,
    log,
  );
  const url = "http://localhost:4173/";
  await ready(url);
  return {
    url,
    stop() {
      preview.kill();
      server.kill();
    },
  };
}

export function watch(url: string, code: string) {
  const client = createWSClient({
    url: `${url.replace(/^http/, "ws")}ws/`,
    connectionParams: { playerId: `sim-${randomUUID()}` },
  });
  const trpc = createTRPCClient<AppRouter>({ links: [wsLink({ client })] });
  let latest: View | null = null;
  let failure: Error | null = null;
  const subscription = trpc.game.watch.subscribe(
    { code },
    {
      onData: (data) => (latest = data),
      onError: (error) => (failure = error),
    },
  );
  return {
    view: () => {
      if (failure) throw failure;
      return latest;
    },
    close: () => {
      subscription.unsubscribe();
      void client.close();
    },
  };
}
