import { createPinia, setActivePinia } from "pinia";
import { beforeEach, expect, test, vi } from "vitest";
import { i18n } from "../i18n/index.ts";
import { useGameStore, type View } from "./game.ts";

vi.mock("../trpc.ts", () => ({
  trpc: new Proxy({}, { get: (_target, _key, receiver: unknown) => receiver }),
}));

beforeEach(() => {
  setActivePinia(createPinia());
});

const custom = {
  firstNight: 0,
  firstNightReminder: "",
  otherNight: 0,
  otherNightReminder: "",
  remindersGlobal: [],
  setup: false,
};

function storytellerView(
  overrides: Partial<Extract<View, { audience: "storyteller" }>>,
) {
  return {
    audience: "storyteller" as const,
    code: "c0de",
    edition: "tb",
    script: null,
    fabled: [],
    bluffs: [null, null, null] as [null, null, null],
    otherPlayers: 0,
    phase: "setup" as const,
    day: 0,
    winner: null,
    revealed: false,
    voteSpeedMs: 3000,
    voteHistoryVisible: true,
    markedSeatId: null,
    nomination: null,
    voteHistory: [],
    now: 0,
    seats: [],
    prompts: [],
    infoCards: [],
    ...overrides,
  };
}

const seat = (role: string) => ({
  id: 1,
  position: 0,
  name: "Ann",
  pronouns: "",
  dead: false,
  ghostVoteUsed: false,
  claimed: false,
  role,
  shownRole: null,
  deliveredRole: null,
  reminders: [],
});

test("a custom script resolves its own roles, fabled, travelers and jinxes", () => {
  const game = useGameStore();
  game.view = storytellerView({
    edition: "custom",
    script: {
      meta: { name: "Penance", author: "TPI" },
      roles: [
        "washerwoman",
        "chambermaid",
        "mathematician",
        {
          ...custom,
          id: "lamplighter",
          name: "Lamplighter",
          team: "outsider",
          ability: "Each night*, you might die.",
          otherNight: 49,
          reminders: ["Lit"],
        },
        {
          ...custom,
          id: "mystic",
          name: "Mystic",
          team: "fabled",
          ability: "You know a secret.",
          reminders: [],
        },
        "djinn",
        "gunslinger",
      ],
    },
  });

  expect(game.edition).toEqual({
    id: "custom",
    name: "Penance",
    author: "TPI",
    roles: [],
  });
  expect([...game.roles.keys()]).toEqual([
    "gunslinger",
    "washerwoman",
    "chambermaid",
    "mathematician",
    "lamplighter",
  ]);
  expect(game.roles.get("lamplighter")).toMatchObject({
    edition: "custom",
    imageAlt: "outsider",
  });
  expect(game.fabledRoles.get("mystic")).toMatchObject({ imageAlt: "fabled" });
  expect([...game.fabledRoles.keys()]).toEqual(
    expect.arrayContaining(["mystic", "djinn", "doomsayer"]),
  );
  expect(game.otherTravelers.has("gunslinger")).toBe(false);
  expect(game.otherTravelers.has("bureaucrat")).toBe(true);
  expect(game.jinxed.map(({ first, second }) => [first.id, second.id])).toEqual(
    [["chambermaid", "mathematician"]],
  );
});

test("ids that no longer resolve render as placeholders", () => {
  const game = useGameStore();
  game.view = storytellerView({ seats: [seat("lamplighter")] });
  expect(game.players[0].role).toEqual({
    id: "lamplighter",
    name: "lamplighter",
    team: "",
    ability: "",
    reminders: [],
    imageAlt: "custom",
  });
  expect(game.role("chef")).toMatchObject({ name: "Chef", team: "townsfolk" });
});

test("reminders are stored in English and shown in the viewer's language", () => {
  const game = useGameStore();
  game.view = storytellerView({
    edition: "custom",
    script: {
      meta: {},
      roles: [
        "poisoner",
        {
          ...custom,
          id: "lamplighter",
          name: "Lamplighter",
          team: "outsider",
          ability: "Each night*, you might die.",
          reminders: ["Lit"],
        },
      ],
    },
  });
  const reminders = [
    { role: "poisoner", name: "Poisoned" },
    { role: "drunk", name: "Drunk" },
    { role: "lamplighter", name: "Lit" },
    { role: "good", name: "Good" },
    { role: "custom", name: "watch Bob" },
  ];
  const names = () => reminders.map((reminder) => game.reminderName(reminder));

  i18n.global.locale.value = "ru";
  expect(names()).toEqual(["Отравлен", "Пьяный", "Lit", "Добро", "watch Bob"]);
  i18n.global.locale.value = "en";
  expect(names()).toEqual(["Poisoned", "Drunk", "Lit", "Good", "watch Bob"]);
});
