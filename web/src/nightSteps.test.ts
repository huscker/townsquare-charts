import { expect, test } from "vitest";
import fabledJson from "../../data/fabled.json";
import rolesJson from "../../data/roles.json";
import { firstNightSteps, otherNightSteps } from "./nightSteps.ts";
import type { Player, Role } from "./stores/game.ts";

const official: Role[] = [...rolesJson, ...fabledJson];
const byId = (...ids: string[]) =>
  ids.flatMap((id) => official.filter((role) => role.id === id));

const seat = (role: Role, position: number): Player => ({
  id: position + 1,
  position,
  name: `Seat ${position}`,
  pronouns: "",
  dead: false,
  ghostVoteUsed: false,
  claimed: true,
  you: false,
  role,
  delivered: false,
  reminders: [],
  marked: false,
  handUp: false,
});

const info = {
  minion: { name: "Minion info", reminder: "Wake the minions." },
  demon: { name: "Demon info", reminder: "Wake the demon." },
};

const script = byId(
  "washerwoman",
  "magician",
  "king",
  "snitch",
  "lunatic",
  "poisoner",
  "imp",
  "thief",
  "gunslinger",
);
const sevenPlayers = byId(
  "washerwoman",
  "magician",
  "king",
  "snitch",
  "lunatic",
  "poisoner",
  "imp",
).map(seat);

test("minion and demon info wake between the magician, snitch, lunatic and king", () => {
  const steps = firstNightSteps(
    script,
    byId("stormcatcher"),
    sevenPlayers,
    info,
  );
  expect(steps.map(({ name, firstNight }) => [name, firstNight])).toEqual([
    ["Storm Catcher", 1],
    ["Magician", 5],
    ["Minion info", 6],
    ["Snitch", 7],
    ["Lunatic", 8],
    ["Demon info", 9],
    ["King", 10],
    ["Poisoner", 17],
    ["Washerwoman", 33],
  ]);
  const [, , minion, , , demon] = steps;
  expect(minion).toMatchObject({
    id: "evil",
    team: "minion",
    reminder: "Wake the minions.",
  });
  expect(minion.players.map(({ name }) => name)).toEqual(["Seat 5"]);
  expect(demon.players.map(({ name }) => name)).toEqual(["Seat 6"]);
  expect(steps.find(({ id }) => id === "king")?.players).toEqual([
    sevenPlayers[2],
  ]);
});

test("six players get no evil info and travellers wake only when seated", () => {
  const sixPlayers = sevenPlayers.slice(0, 6);
  expect(
    firstNightSteps(script, [], sixPlayers, info).map(({ id }) => id),
  ).toEqual([
    "magician",
    "snitch",
    "lunatic",
    "king",
    "poisoner",
    "washerwoman",
  ]);
  const withThief = [...sixPlayers, seat(byId("thief")[0], 6)];
  expect(
    firstNightSteps(script, [], withThief, info).map(({ id }) => id),
  ).toEqual([
    "thief",
    "magician",
    "evil",
    "snitch",
    "lunatic",
    "evil",
    "king",
    "poisoner",
    "washerwoman",
  ]);
});

test("other nights follow their own order without evil info", () => {
  expect(
    otherNightSteps(script, byId("toymaker"), sevenPlayers).map(
      ({ id, reminder }) => [id, Boolean(reminder)],
    ),
  ).toEqual([
    ["toymaker", true],
    ["poisoner", true],
    ["lunatic", true],
    ["imp", true],
    ["king", true],
  ]);
});
