import { z } from "zod";
import editions from "../../data/editions.json" with { type: "json" };
import fabled from "../../data/fabled.json" with { type: "json" };
import roles from "../../data/roles.json" with { type: "json" };

const officialTeams = new Map<string, string>(
  [...roles, ...fabled].map(({ id, team }) => [id, team]),
);

const clean = (id: string) => id.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");

const customRole = z.looseObject({
  id: z.string(),
  name: z.string().min(1),
  ability: z.string().min(1),
  team: z
    .enum(["townsfolk", "outsider", "minion", "demon", "traveler", "fabled"])
    .default("townsfolk"),
  firstNight: z.number().transform(Math.abs).default(0),
  firstNightReminder: z.string().default(""),
  otherNight: z.number().transform(Math.abs).default(0),
  otherNightReminder: z.string().default(""),
  reminders: z.array(z.string()).default([]),
  remindersGlobal: z.array(z.string()).default([]),
  setup: z.boolean().default(false),
});

const scriptMeta = z.looseObject({
  name: z.string().optional(),
  author: z.string().optional(),
  logo: z.string().optional(),
});

export const script = z.object({
  meta: scriptMeta,
  roles: z.array(z.union([z.string(), customRole])),
});

export type Script = z.infer<typeof script>;

export const scriptJson = z
  .array(
    z.union([
      z.string().transform((id) => ({ id })),
      z.looseObject({ id: z.string() }),
    ]),
  )
  .transform((entries) => {
    const result: { script: Script; unknown: string[] } = {
      script: { meta: {}, roles: [] },
      unknown: [],
    };
    for (const { id, ...entry } of entries) {
      const role = clean(id);
      const meta = scriptMeta.safeParse(entry);
      const custom = customRole.safeParse({ ...entry, id: role });
      if (id === "_meta" && meta.success) result.script.meta = meta.data;
      else if (officialTeams.has(role)) result.script.roles.push(role);
      else if (custom.success) result.script.roles.push(custom.data);
      else result.unknown.push(id);
    }
    return result;
  });

const slot = z.string().nullable();

export const bluffs = z.tuple([slot, slot, slot]);

export type Bluffs = z.infer<typeof bluffs>;

export const editionIds = editions.map(({ id }) => id);

export function teamOf(role: string, script: Script | null) {
  return (
    officialTeams.get(role) ??
    script?.roles
      .filter((entry) => typeof entry !== "string")
      .find(({ id }) => id === role)?.team
  );
}

export function isTraveler(role: string | null, script: Script | null) {
  return role !== null && teamOf(role, script) === "traveler";
}
