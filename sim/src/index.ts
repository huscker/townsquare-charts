import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createAgent } from "./agent.ts";
import { control, launch, openPage } from "./browser.ts";
import { createChat, roomOf } from "./chat.ts";
import { rulesSearch, writePrompts } from "./docs.ts";
import { play } from "./game.ts";
import { writeReport } from "./report.ts";
import { startSite, watch } from "./site.ts";
import { type Log, serveTools } from "./tools.ts";

const env = process.env;
const storyteller = "Рассказчик";
const players = (env.SIM_PLAYERS ?? "Аня,Борис,Вика,Глеб,Даша,Егор,Женя").split(
  ",",
);
const names = [storyteller, ...players];
const port = Number(env.SIM_MCP_PORT ?? 8931);
const dir = new URL(
  `../runs/${new Date().toISOString().replaceAll(":", "-")}/`,
  import.meta.url,
).pathname;
mkdirSync(`${dir}cwd`, { recursive: true });
let closing = false;
const log: Log = (event) => {
  if (closing) return;
  appendFileSync(
    `${dir}events.jsonl`,
    `${JSON.stringify({ at: new Date().toISOString(), ...event })}\n`,
  );
};
console.log(`run: ${dir}`);

const site = env.SIM_SITE
  ? { url: new URL(env.SIM_SITE).href, stop() {} }
  : await startSite(`${dir}pglite`, log);
const origin = new URL(site.url).origin;
const browser = await launch(
  env.SIM_CHROMIUM,
  env.HTTPS_PROXY,
  new URL(site.url).hostname,
);
const chat = createChat((message) =>
  log({
    type: "chat",
    room: roomOf(message),
    from: message.from,
    text: message.text,
  }),
);
const pages = await Promise.all(
  names.map((name) =>
    openPage(browser, (text) => log({ type: "browser", agent: name, text })),
  ),
);
const docs = env.SIM_DOCS ?? `${env.HOME}/work/huscker/botc-materials`;
const tools = serveTools(
  port,
  chat,
  new Map(names.map((name, index) => [name, control(pages[index], origin)])),
  log,
  storyteller,
  rulesSearch(docs),
);
const prompts = writePrompts(dir, docs, site.url, storyteller, players);
const agents = names.map((name, index) => {
  const mcpFile = `${dir}mcp-${index}.json`;
  writeFileSync(
    mcpFile,
    JSON.stringify({
      mcpServers: {
        sim: {
          type: "http",
          url: `http://127.0.0.1:${port}/mcp/${encodeURIComponent(name)}`,
        },
      },
    }),
  );
  const role = index ? "PLAYER" : "ST";
  const systemFile = prompts.get(name);
  if (!systemFile) throw new Error(`no prompt for ${name}`);
  return createAgent({
    name,
    model:
      env[`SIM_${role}_MODEL`] ??
      (index ? "claude-haiku-5-5" : "claude-opus-5-5"),
    effort: env[`SIM_${role}_EFFORT`] ?? "medium",
    systemFile,
    mcpFile,
    cwd: `${dir}cwd`,
    limitMs: Number(env.SIM_TURN_MS ?? 900000),
    log,
  });
});

const watchers: ReturnType<typeof watch>[] = [];
try {
  await play({
    storyteller: agents[0],
    players: agents.slice(1),
    observe() {
      const code = new URL(pages[0].url()).hash.slice(1);
      if (!code) throw new Error("the storyteller has not created a game");
      log({ type: "game", code });
      const watcher = watch(site.url, code);
      watchers.push(watcher);
      return watcher.view;
    },
    rounds: Number(env.SIM_ROUNDS ?? 2),
    maxDays: Number(env.SIM_MAX_DAYS ?? 4),
    setupOnly: env.SIM_STOP === "setup",
    log,
  });
} finally {
  closing = true;
  for (const watcher of watchers) watcher.close();
  tools.close();
  await browser.close();
  site.stop();
  writeReport(dir);
  console.log(`report: ${dir}report.md`);
}
