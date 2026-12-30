import { createServer, type IncomingMessage } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { Site } from "./browser.ts";
import { type createChat, type Message, roomOf } from "./chat.ts";

type Chat = ReturnType<typeof createChat>;
export type Log = (event: Record<string, unknown>) => void;

const format = (messages: Message[]) =>
  messages.length
    ? messages
        .map(
          (message) => `[${roomOf(message)}] ${message.from}: ${message.text}`,
        )
        .join("\n")
    : "Новых сообщений нет.";

function toolsFor(
  name: string,
  site: Site,
  chat: Chat,
  names: string[],
  log: Log,
  search?: (query: string) => string,
) {
  const server = new McpServer({ name: "sim", version: "1.0.0" });
  const others = names.filter((other) => other !== name);

  async function call(
    tool: string,
    args: object,
    run: () => Promise<string> | string,
  ) {
    try {
      const result = await run();
      log({ type: "tool", agent: name, tool, args, result });
      return { content: [{ type: "text" as const, text: result }] };
    } catch (error) {
      log({ type: "tool", agent: name, tool, args, error: String(error) });
      throw error;
    }
  }

  server.registerTool(
    "chat_read",
    { description: "Прочитать новые сообщения чата, которых ты ещё не видел." },
    () => call("chat_read", {}, () => format(chat.unread(name))),
  );
  server.registerTool(
    "chat_send",
    {
      description: `Написать в чат. to: пустой список, чтобы написать на общую площадь (видят все), или имена участников для личной комнаты (видят только ты и они). Участники: ${others.join(", ")}.`,
      inputSchema: { to: z.array(z.string()), text: z.string().min(1) },
    },
    ({ to, text }) =>
      call("chat_send", { to, text }, () => {
        const unknown = to.filter((member) => !others.includes(member));
        if (unknown.length) {
          throw new Error(
            `Нет таких участников: ${unknown.join(", ")}. Участники: ${others.join(", ")}.`,
          );
        }
        chat.send(name, to, text);
        return "Отправлено.";
      }),
  );
  server.registerTool(
    "site_snapshot",
    {
      description:
        "Показать текущую страницу сайта игры: дерево элементов, у элементов есть ref для действий.",
    },
    () => call("site_snapshot", {}, site.snapshot),
  );
  server.registerTool(
    "site_open",
    {
      description: "Открыть адрес на сайте игры.",
      inputSchema: { url: z.string() },
    },
    ({ url }) => call("site_open", { url }, () => site.open(url)),
  );
  server.registerTool(
    "site_click",
    {
      description: "Нажать на элемент страницы по его ref из снимка.",
      inputSchema: { ref: z.string() },
    },
    ({ ref }) => call("site_click", { ref }, () => site.click(ref)),
  );
  server.registerTool(
    "site_type",
    {
      description: "Ввести текст в поле по его ref; submit нажимает Enter.",
      inputSchema: {
        ref: z.string(),
        text: z.string(),
        submit: z.boolean().optional(),
      },
    },
    ({ ref, text, submit }) =>
      call("site_type", { ref, text, submit }, () =>
        site.type(ref, text, submit ?? false),
      ),
  );
  server.registerTool(
    "site_press",
    {
      description:
        "Нажать клавишу на клавиатуре, например Escape, Enter или букву.",
      inputSchema: { key: z.string() },
    },
    ({ key }) => call("site_press", { key }, () => site.press(key)),
  );
  server.registerTool(
    "site_dialog",
    {
      description:
        "Ответить на окно браузера (alert, confirm, prompt): accept соглашается или отменяет, text это ответ для prompt.",
      inputSchema: { accept: z.boolean(), text: z.string().optional() },
    },
    ({ accept, text }) =>
      call("site_dialog", { accept, text }, () => site.answer(accept, text)),
  );
  server.registerTool(
    "site_wait",
    {
      description:
        "Подождать на странице несколько секунд, например пока идёт отсчёт голосов.",
      inputSchema: { seconds: z.number().int().min(1).max(30) },
    },
    ({ seconds }) => call("site_wait", { seconds }, () => site.wait(seconds)),
  );
  server.registerTool(
    "report_problem",
    {
      description:
        "Сообщить о проблеме сайта: что-то сломано, непонятно или мешает играть.",
      inputSchema: { text: z.string().min(1) },
    },
    ({ text }) =>
      call("report_problem", { text }, () => {
        log({ type: "problem", agent: name, text });
        return "Записано, спасибо.";
      }),
  );
  if (search) {
    server.registerTool(
      "rules_search",
      {
        description:
          "Найти в официальных правилах и альманахе Trouble Brewing абзацы по ключевым словам, например «Пьяница», «номинация», «отравлен».",
        inputSchema: { query: z.string().min(2) },
      },
      ({ query }) => call("rules_search", { query }, () => search(query)),
    );
  }
  return server;
}

async function body(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return JSON.parse(Buffer.concat(chunks).toString()) as unknown;
}

export function serveTools(
  port: number,
  chat: Chat,
  sites: Map<string, Site>,
  log: Log,
  storyteller: string,
  search: (query: string) => string,
) {
  const names = [...sites.keys()];
  const http = createServer((request, response) => {
    const name = decodeURIComponent(
      /^\/mcp\/([^/?]+)/.exec(request.url ?? "")?.[1] ?? "",
    );
    const site = sites.get(name);
    if (request.method !== "POST" || !site) {
      response.writeHead(request.method === "POST" ? 404 : 405).end();
      return;
    }
    void (async () => {
      const server = toolsFor(
        name,
        site,
        chat,
        names,
        log,
        name === storyteller ? search : undefined,
      );
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      response.on("close", () => {
        void transport.close();
        void server.close();
      });
      await server.connect(transport);
      await transport.handleRequest(request, response, await body(request));
    })();
  });
  http.listen(port, "127.0.0.1");
  return http;
}
