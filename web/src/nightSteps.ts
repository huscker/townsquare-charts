import type { Player, Role } from "./stores/game.ts";

type Night = "firstNight" | "otherNight";
type Info = { name: string; reminder: string };
export type Step = Role & { players: Player[]; reminder?: string };

const holders = (players: Player[], matches: (role: Role) => boolean) =>
  players.filter(({ role }) => role && matches(role));

function steps(
  night: Night,
  roles: Role[],
  fabled: Role[],
  players: Player[],
  extra: Step[],
): Step[] {
  return [
    ...extra,
    ...roles
      .map((role) => ({
        ...role,
        players: holders(players, ({ id }) => id === role.id),
      }))
      .filter(
        (role) =>
          role[night] && (role.team !== "traveler" || role.players.length),
      ),
    ...fabled
      .filter((role) => role[night])
      .map((role) => ({ ...role, players: [] })),
  ]
    .toSorted((a, b) => (a[night] ?? 0) - (b[night] ?? 0))
    .map((role) => ({ ...role, reminder: role[`${night}Reminder` as const] }));
}

export function firstNightSteps(
  roles: Role[],
  fabled: Role[],
  players: Player[],
  info: Record<"minion" | "demon", Info>,
) {
  const evil =
    players.length > 6
      ? (
          [
            ["minion", 6],
            ["demon", 9],
          ] as const
        ).map(([team, firstNight]) => ({
          id: "evil",
          team,
          firstNight,
          name: info[team].name,
          firstNightReminder: info[team].reminder,
          ability: "",
          reminders: [],
          players: holders(players, (role) => role.team === team),
        }))
      : [];
  return steps("firstNight", roles, fabled, players, evil);
}

export function otherNightSteps(
  roles: Role[],
  fabled: Role[],
  players: Player[],
) {
  return steps("otherNight", roles, fabled, players, []);
}
