import { readFileSync, writeFileSync } from "node:fs";

type Event = Record<string, unknown> & { type: string };

const list = (title: string, lines: string[]) =>
  `## ${title} (${lines.length})\n\n${lines.map((line) => `- ${line}`).join("\n") || "нет"}\n`;

export function writeReport(dir: string) {
  const events = readFileSync(`${dir}events.jsonl`, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Event);
  const of = (type: string) => events.filter((event) => event.type === type);
  const turns = of("turn");
  const cost = new Map<string, number>();
  for (const { agent, cost: spent } of turns) {
    cost.set(String(agent), (cost.get(String(agent)) ?? 0) + Number(spent));
  }
  const total = [...cost.values()].reduce((sum, value) => sum + value, 0);
  const last = of("phase").at(-1);
  const report = [
    `# Прогон симуляции\n`,
    `Итог: фаза ${String(last?.phase)}, победитель ${String(last?.winner)}. Ходов агентов: ${turns.length}, сообщений в чате: ${of("chat").length}.\n`,
    `Стоимость по ценам API: $${total.toFixed(2)} (${[...cost].map(([agent, spent]) => `${agent} $${spent.toFixed(3)}`).join(", ")}).\n`,
    list(
      "Проблемы, о которых сообщили агенты",
      of("problem").map(
        ({ agent, text }) => `${String(agent)}: ${String(text)}`,
      ),
    ),
    list(
      "Ошибки инструментов",
      of("tool")
        .filter(({ error }) => error)
        .map(
          ({ agent, tool, error }) =>
            `${String(agent)} ${String(tool)}: ${String(error)}`,
        ),
    ),
    list(
      "Ошибки браузера",
      of("browser").map(
        ({ agent, text }) => `${String(agent)}: ${String(text)}`,
      ),
    ),
    list(
      "Вывод процессов сайта",
      of("process").map(({ text }) => String(text).trim()),
    ),
  ].join("\n");
  writeFileSync(`${dir}report.md`, report);
}
