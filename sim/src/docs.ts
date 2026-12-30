import { readFileSync, writeFileSync } from "node:fs";
import ru from "../../web/src/i18n/ru.ts";

type Role = {
  name: string;
  name_ru: string;
  ability_ru: string;
  team: keyof typeof ru.teams;
  edition: string;
  firstNight: number;
  otherNight: number;
  firstNightReminder: string;
  otherNightReminder: string;
};

const read = (path: string | URL) => readFileSync(path, "utf8");
const template = (name: string) =>
  read(new URL(`../prompts/${name}.md`, import.meta.url));

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    if (!(key in values)) throw new Error(`no value for {{${key}}}`);
    return values[key];
  });
}

const teams = ["townsfolk", "outsider", "minion", "demon"] as const;
const playable = new Set<string>(teams);
const roles = (
  JSON.parse(read(new URL("../../data/roles.json", import.meta.url))) as Role[]
).filter(({ edition, team }) => edition === "tb" && playable.has(team));

const script = teams
  .map(
    (team) =>
      `## ${ru.teams[team]}\n\n${roles
        .filter((role) => role.team === team)
        .map((role) => `- **${role.name_ru}**: ${role.ability_ru}`)
        .join("\n")}`,
  )
  .join("\n\n");

const night = (order: "firstNight" | "otherNight", reminder: keyof Role) =>
  roles
    .filter((role) => role[order] > 0)
    .sort((a, b) => a[order] - b[order])
    .map((role) => `- ${role.name_ru} (${role.name}): ${role[reminder]}`)
    .join("\n");

const nights = `## Первая ночь\n\nСначала приспешники узнают друг друга и Демона, а Демон узнаёт приспешников и три не занятые добрые роли (см. правила).\n\n${night("firstNight", "firstNightReminder")}\n\n## Остальные ночи\n\n${night("otherNight", "otherNightReminder")}`;

export function writePrompts(
  dir: string,
  docs: string,
  url: string,
  storyteller: string,
  players: string[],
) {
  const rules = read(`${docs}/ru/rules-explanation.md`);
  const shared = {
    rules,
    script,
    storyteller,
    players: players.join(", "),
  };
  const files = new Map<string, string>();
  const write = (name: string, text: string) => {
    const file = `${dir}system-${files.size}.md`;
    writeFileSync(file, text);
    files.set(name, file);
  };
  write(
    storyteller,
    fill(template("storyteller"), {
      ...shared,
      url,
      nights,
      rulebook: read(`${docs}/ru/rulebook.txt`),
      almanac: read(`${docs}/en/trouble-brewing-almanac.txt`),
    }),
  );
  for (const name of players) {
    write(name, fill(template("player"), { ...shared, name }));
  }
  return files;
}
