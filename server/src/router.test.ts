import { assert, beforeAll, expect, test } from "vitest";
import { type Db, openDb } from "./db.ts";
import { appRouter } from "./router.ts";

let db: Db;

beforeAll(async () => {
  db = await openDb();
});

const storyteller = "storyteller-id";

function caller(playerId: string, signal?: AbortSignal) {
  return appRouter.createCaller({ db, playerId }, { signal });
}

async function watch(playerId: string, code: string) {
  const controller = new AbortController();
  const views = await caller(playerId, controller.signal).game.watch({ code });
  const iterator = views[Symbol.asyncIterator]();
  return {
    async next() {
      const result = await iterator.next();
      assert(!result.done);
      return result.value;
    },
    async stop() {
      await iterator.return?.();
      controller.abort();
    },
  };
}

async function viewOf(playerId: string, code: string) {
  const views = await watch(playerId, code);
  const view = await views.next();
  await views.stop();
  return view;
}

async function storytellerView(code: string) {
  const view = await viewOf(storyteller, code);
  assert(view.audience === "storyteller");
  return view;
}

async function gameWithSeats(...names: string[]) {
  const { code } = await caller(storyteller).game.create();
  for (const name of names) await caller(storyteller).seat.add({ code, name });
  return {
    code,
    ids: (await viewOf(storyteller, code)).seats.map(({ id }) => id),
  };
}

function hidden(view: unknown, texts: string[]) {
  for (const text of texts) expect(JSON.stringify(view)).not.toContain(text);
}

test("every storyteller-only procedure rejects anyone else", async () => {
  const {
    code,
    ids: [ann, bob],
  } = await gameWithSeats("Ann", "Bob");
  await caller(storyteller).reminder.add({
    code,
    seatId: ann,
    role: "imp",
    name: "Dead",
  });
  await caller("ann-id").seat.claim({ code, seatId: ann });
  await caller("bob-id").seat.claim({ code, seatId: bob });
  const before = await storytellerView(code);
  const player = caller("bob-id");
  const calls = {
    "game.update": () => player.game.update({ code, set: { edition: "bmr" } }),
    "game.setScript": () => player.game.setScript({ code, script: ["imp"] }),
    "game.assignRoles": () => player.game.assignRoles({ code, roles: ["imp"] }),
    "game.sendCharacters": () => player.game.sendCharacters({ code }),
    "game.importState": () => player.game.importState({ code, state: before }),
    "seat.add": () => player.seat.add({ code, name: "Eve" }),
    "seat.remove": () => player.seat.remove({ code, seatId: ann }),
    "seat.update": () =>
      player.seat.update({ code, seatId: ann, set: { dead: true } }),
    "seat.move": () => player.seat.move({ code, seatId: ann, position: 1 }),
    "seat.swap": () =>
      player.seat.swap({ code, seatId: ann, otherSeatId: bob }),
    "seat.randomize": () => player.seat.randomize({ code }),
    "seat.removeAll": () => player.seat.removeAll({ code }),
    "seat.clearRoles": () => player.seat.clearRoles({ code }),
    "seat.vacate on another seat": () =>
      player.seat.vacate({ code, seatId: ann }),
    "seat.setPronouns on another seat": () =>
      player.seat.setPronouns({ code, seatId: ann, pronouns: "they" }),
    "reminder.add": () =>
      player.reminder.add({ code, seatId: ann, role: "imp", name: "Dead" }),
    "reminder.remove": () =>
      player.reminder.remove({ code, id: before.seats[0].reminders[0].id }),
  };
  for (const [name, call] of Object.entries(calls)) {
    await expect(call(), name).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
  expect(await storytellerView(code)).toEqual(before);
});

test("each audience sees only what it may", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee],
  } = await gameWithSeats("Ann", "Bob", "Cid", "Dee");
  const st = caller(storyteller);
  await caller("ann-id").seat.claim({ code, seatId: ann });
  await caller("bob-id").seat.claim({ code, seatId: bob });
  await caller("dee-id").seat.claim({ code, seatId: dee });
  await st.seat.update({ code, seatId: ann, set: { role: "drunk" } });
  await st.seat.update({ code, seatId: ann, set: { shownRole: "chef" } });
  await st.seat.update({ code, seatId: bob, set: { role: "gunslinger" } });
  await st.seat.update({ code, seatId: cid, set: { role: "imp" } });
  await st.seat.update({ code, seatId: dee, set: { role: "empath" } });
  await st.reminder.add({
    code,
    seatId: dee,
    role: "poisoner",
    name: "Poisoned",
  });
  await st.game.update({ code, set: { bluffs: ["soldier", "mayor", null] } });
  await st.game.sendCharacters({ code });
  const annNotes = [
    { targetSeatId: cid, slot: null, role: "baron", name: null },
    { targetSeatId: dee, slot: null, role: "custom", name: "ann suspects" },
    { targetSeatId: null, slot: 0, role: "virgin", name: null },
  ];
  await caller("ann-id").seat.setNotes({ code, notes: annNotes });
  await caller("dee-id").seat.setNotes({
    code,
    notes: [
      { targetSeatId: ann, slot: null, role: "saint", name: "dee secret" },
    ],
  });

  const seat = (
    id: number,
    position: number,
    name: string,
    claimed = true,
  ) => ({
    id,
    position,
    name,
    pronouns: "",
    dead: false,
    ghostVoteUsed: false,
    claimed,
  });
  const shared = { code, edition: "tb", script: null, fabled: [], watchers: 1 };
  const publicSeats = [
    { ...seat(ann, 0, "Ann"), role: null },
    { ...seat(bob, 1, "Bob"), role: "gunslinger" },
    { ...seat(cid, 2, "Cid", false), role: null },
    { ...seat(dee, 3, "Dee"), role: null },
  ];
  const storytellerSeat = (role: string, shownRole: string | null = null) => ({
    role,
    shownRole,
    deliveredRole: shownRole ?? role,
    reminders: [],
  });

  const stView = await viewOf(storyteller, code);
  expect(stView).toEqual({
    audience: "storyteller",
    ...shared,
    bluffs: ["soldier", "mayor", null],
    seats: [
      { ...seat(ann, 0, "Ann"), ...storytellerSeat("drunk", "chef") },
      { ...seat(bob, 1, "Bob"), ...storytellerSeat("gunslinger") },
      { ...seat(cid, 2, "Cid", false), ...storytellerSeat("imp") },
      {
        ...seat(dee, 3, "Dee"),
        ...storytellerSeat("empath"),
        reminders: [
          {
            id: expect.any(Number),
            seatId: dee,
            role: "poisoner",
            name: "Poisoned",
          },
        ],
      },
    ],
  });

  const annView = await viewOf("ann-id", code);
  expect(annView).toEqual({
    audience: "player",
    ...shared,
    seats: publicSeats,
    seatId: ann,
    deliveredRole: "chef",
    notes: annNotes.map((note) => ({
      ...note,
      id: expect.any(Number),
      ownerSeatId: ann,
    })),
  });

  const deeView = await viewOf("dee-id", code);
  expect(deeView).toMatchObject({ seatId: dee, deliveredRole: "empath" });

  const spectatorView = await viewOf("eve-id", code);
  expect(spectatorView).toEqual({
    audience: "spectator",
    ...shared,
    seats: publicSeats,
  });

  const secrets = ["drunk", "imp", "poisoner", "Poisoned", "soldier", "mayor"];
  hidden(annView, [...secrets, "empath", "saint", "dee secret", "-id"]);
  hidden(deeView, [...secrets, "chef", "baron", "ann suspects", "virgin"]);
  hidden(spectatorView, [...secrets, "chef", "empath", "baron", "saint"]);
  hidden(stView, ["baron", "ann suspects", "virgin", "saint", "-id"]);
});

test("move, swap and remove keep roles, reminders and notes on their seats", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee],
  } = await gameWithSeats("Ann", "Bob", "Cid", "Dee");
  const st = caller(storyteller);
  const expected = {
    ann: { id: ann, role: "chef", reminders: [] as string[] },
    bob: { id: bob, role: "empath", reminders: ["Dead"] },
    cid: { id: cid, role: "imp", reminders: [] },
    dee: { id: dee, role: "monk", reminders: [] },
  };
  for (const { id, role } of Object.values(expected)) {
    await st.seat.update({ code, seatId: id, set: { role } });
  }
  await st.reminder.add({ code, seatId: bob, role: "imp", name: "Dead" });
  await caller("ann-id").seat.claim({ code, seatId: ann });
  await caller("ann-id").seat.setNotes({
    code,
    notes: [
      { targetSeatId: cid, slot: null, role: "baron", name: null },
      { targetSeatId: bob, slot: null, role: "custom", name: "liar" },
    ],
  });
  const order = async () =>
    (await storytellerView(code)).seats.map((seat) => ({
      id: seat.id,
      position: seat.position,
      role: seat.role,
      reminders: seat.reminders.map(({ name }) => name),
    }));
  const at = (...names: (keyof typeof expected)[]) =>
    names.map((name, position) => ({ ...expected[name], position }));

  await st.seat.move({ code, seatId: ann, position: 2 });
  expect(await order()).toEqual(at("bob", "cid", "ann", "dee"));

  await st.seat.swap({ code, seatId: bob, otherSeatId: dee });
  expect(await order()).toEqual(at("dee", "cid", "ann", "bob"));

  await st.seat.remove({ code, seatId: cid });
  expect(await order()).toEqual(at("dee", "ann", "bob"));
  expect(await viewOf("ann-id", code)).toMatchObject({
    seatId: ann,
    notes: [{ targetSeatId: bob, role: "custom", name: "liar" }],
  });
});

test("watch yields a fresh view after every change", async () => {
  const { code } = await caller(storyteller).game.create();
  const st = await watch(storyteller, code);
  expect(await st.next()).toMatchObject({ seats: [], watchers: 1 });
  const eve = await watch("eve-id", code);
  expect(await eve.next()).toMatchObject({
    audience: "spectator",
    watchers: 2,
  });
  expect(await st.next()).toMatchObject({ watchers: 2 });
  const eveAgain = await watch("eve-id", code);
  expect(await eveAgain.next()).toMatchObject({ watchers: 2 });
  await eveAgain.stop();

  await caller(storyteller).seat.add({ code, name: "Ann" });
  expect(await st.next()).toMatchObject({ seats: [{ name: "Ann" }] });
  expect(await eve.next()).toMatchObject({
    seats: [{ name: "Ann", claimed: false, role: null }],
  });
  await st.stop();
  await eve.stop();
});

test("assigning roles deals exactly the chosen roles to non-traveler seats", async () => {
  const { code, ids } = await gameWithSeats("A", "B", "C", "D", "E", "F");
  const st = caller(storyteller);
  await st.seat.update({ code, seatId: ids[0], set: { shownRole: "chef" } });
  await st.seat.update({ code, seatId: ids[2], set: { role: "gunslinger" } });
  const roles = ["imp", "baron", "empath", "empath", "chef"];
  await st.game.assignRoles({ code, roles });
  const { seats } = await storytellerView(code);
  expect(seats[2].role).toBe("gunslinger");
  expect(seats[0].shownRole).toBeNull();
  expect(
    seats
      .filter((_, index) => index !== 2)
      .map(({ role }) => role)
      .toSorted(),
  ).toEqual(roles.toSorted());
  await expect(
    st.game.assignRoles({ code, roles: [...roles, "monk"] }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});

test("custom scripts keep official definitions and report unknown entries", async () => {
  const { code } = await caller(storyteller).game.create();
  const lamplighter = {
    id: "Lamp_Lighter",
    name: "Lamplighter",
    team: "outsider",
    ability: "Each night*, if either good living neighbor is drunk, you die.",
    otherNight: -49,
    image: "https://example.com/lamplighter.png",
  };
  expect(
    await caller(storyteller).game.setScript({
      code,
      script: [
        { id: "_meta", name: "Penance", author: "TPI" },
        "washerwoman",
        { id: "Fortune_Teller" },
        { id: "imp", name: "Fake Imp", team: "townsfolk", ability: "None." },
        lamplighter,
        { id: "mystery" },
        { id: "broken", name: "Broken" },
        "djinn",
      ],
    }),
  ).toEqual({ unknown: ["mystery", "broken"] });
  expect(await storytellerView(code)).toMatchObject({
    edition: "custom",
    fabled: ["djinn"],
    script: {
      meta: { name: "Penance", author: "TPI" },
      roles: [
        "washerwoman",
        "fortuneteller",
        "imp",
        {
          ...lamplighter,
          id: "lamplighter",
          otherNight: 49,
          firstNight: 0,
          firstNightReminder: "",
          otherNightReminder: "",
          reminders: [],
          remindersGlobal: [],
          setup: false,
        },
        "djinn",
      ],
    },
  });
});

test("players claim one seat at a time and vacate their own", async () => {
  const {
    code,
    ids: [one, two],
  } = await gameWithSeats("One", "Two");
  const ann = caller("ann-id");
  const bob = caller("bob-id");
  await expect(ann.seat.setNotes({ code, notes: [] })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await ann.seat.claim({ code, seatId: one });
  await expect(bob.seat.claim({ code, seatId: one })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await ann.seat.claim({ code, seatId: two });
  await ann.seat.setPronouns({ code, seatId: two, pronouns: "she" });
  expect(await viewOf("ann-id", code)).toMatchObject({
    seatId: two,
    seats: [{ claimed: false }, { claimed: true, pronouns: "she" }],
  });
  await bob.seat.claim({ code, seatId: one });
  await ann.seat.vacate({ code, seatId: two });
  await caller(storyteller).seat.vacate({ code, seatId: one });
  expect(await viewOf("bob-id", code)).toMatchObject({
    audience: "spectator",
    seats: [{ claimed: false }, { claimed: false }],
  });
});

test("importing a storyteller view rebuilds its grimoire", async () => {
  const { code, ids } = await gameWithSeats("Ann", "Bob");
  const st = caller(storyteller);
  await st.game.setScript({ code, script: ["imp", "chef", "doomsayer"] });
  await st.game.update({ code, set: { bluffs: [null, "chef", null] } });
  await st.seat.update({
    code,
    seatId: ids[1],
    set: { role: "imp", dead: true, ghostVoteUsed: true },
  });
  await st.seat.setPronouns({ code, seatId: ids[1], pronouns: "he" });
  await st.reminder.add({ code, seatId: ids[1], role: "imp", name: "Dead" });
  const exported = await storytellerView(code);

  const { code: copy } = await st.game.create();
  await st.game.importState({ code: copy, state: exported });
  expect(await storytellerView(copy)).toEqual({
    ...exported,
    code: copy,
    seats: exported.seats.map((seat) => ({
      ...seat,
      id: expect.any(Number),
      reminders: seat.reminders.map((reminder) => ({
        ...reminder,
        id: expect.any(Number),
        seatId: expect.any(Number),
      })),
    })),
  });
});

test("a game holds at most 20 seats", async () => {
  const { code } = await gameWithSeats(
    ...Array.from({ length: 20 }, (_, index) => `Player ${index}`),
  );
  await expect(
    caller(storyteller).seat.add({ code, name: "Extra" }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  expect((await storytellerView(code)).seats).toHaveLength(20);
});

test("removing all players also clears bluffs and fabled", async () => {
  const { code } = await gameWithSeats("Ann", "Bob");
  const st = caller(storyteller);
  await st.game.update({
    code,
    set: { bluffs: ["chef", null, "monk"], fabled: ["doomsayer"] },
  });
  await st.seat.removeAll({ code });
  expect(await storytellerView(code)).toMatchObject({
    seats: [],
    bluffs: [null, null, null],
    fabled: [],
  });
});

test("clearing roles resets characters, statuses, reminders, bluffs and fabled", async () => {
  const {
    code,
    ids: [ann, bob],
  } = await gameWithSeats("Ann", "Bob");
  const st = caller(storyteller);
  await caller("ann-id").seat.claim({ code, seatId: ann });
  await st.seat.setPronouns({ code, seatId: ann, pronouns: "she" });
  await st.seat.update({
    code,
    seatId: ann,
    set: { role: "drunk", dead: true, ghostVoteUsed: true },
  });
  await st.seat.update({ code, seatId: ann, set: { shownRole: "chef" } });
  await st.seat.update({ code, seatId: bob, set: { role: "imp" } });
  await st.reminder.add({ code, seatId: bob, role: "imp", name: "Dead" });
  await st.game.update({
    code,
    set: { bluffs: ["monk", null, null], fabled: ["doomsayer"] },
  });
  await st.game.sendCharacters({ code });
  await st.seat.clearRoles({ code });
  const cleared = {
    role: null,
    shownRole: null,
    deliveredRole: null,
    dead: false,
    ghostVoteUsed: false,
    reminders: [],
  };
  expect(await storytellerView(code)).toMatchObject({
    bluffs: [null, null, null],
    fabled: [],
    seats: [
      { id: ann, name: "Ann", pronouns: "she", claimed: true, ...cleared },
      { id: bob, name: "Bob", claimed: false, ...cleared },
    ],
  });
});
