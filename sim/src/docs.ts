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

const personas = template("personas")
  .split(/^---$/m)
  .map((persona) => persona.trim());

const nights = `## Первая ночь\n\nСначала приспешники узнают друг друга и Демона, а Демон узнаёт приспешников и три не занятые добрые роли (см. правила).\n\n${night("firstNight", "firstNightReminder")}\n\n## Остальные ночи\n\n${night("otherNight", "otherNightReminder")}`;

export function writePrompts(
  dir: string,
  docs: string,
  url: string,
  storyteller: string,
  players: string[],
) {
  if (players.length > personas.length) {
    throw new Error(
      `${players.length} players but only ${personas.length} personas`,
    );
  }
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
  write(storyteller, fill(template("storyteller"), { ...shared, url, nights }));
  for (const [index, name] of players.entries()) {
    write(
      name,
      fill(template("player"), { ...shared, name, persona: personas[index] }),
    );
  }
  return files;
}

export function rulesSearch(docs: string) {
  const paragraphs = [
    ["правила", read(`${docs}/ru/rulebook.txt`)],
    ["альманах", read(`${docs}/en/trouble-brewing-almanac.txt`)],
  ].flatMap(([source, text]) =>
    text
      .split(/\n\s*\n/)
      .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
      .filter((paragraph) => paragraph.length > 40)
      .map((paragraph) => ({
        source,
        paragraph,
        lower: paragraph.toLowerCase(),
      })),
  );
  return (query: string) => {
    const stems = query
      .toLowerCase()
      .split(/[^\p{L}\d]+/u)
      .filter((word) => word.length > 2)
      .map((word) => (word.length > 5 ? word.slice(0, -2) : word));
    const weights = stems.map((stem) => {
      const hits = paragraphs.filter(({ lower }) => lower.includes(stem));
      return hits.length ? Math.log(paragraphs.length / hits.length) : 0;
    });
    const found = paragraphs
      .map((entry) => ({
        ...entry,
        score: stems.reduce(
          (sum, stem, index) =>
            entry.lower.includes(stem) ? sum + weights[index] : sum,
          0,
        ),
      }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    return found.length
      ? found
          .map(({ source, paragraph }) => `[${source}] ${paragraph}`)
          .join("\n\n")
      : "Ничего не найдено.";
  };
}
