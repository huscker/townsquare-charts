import { assert, beforeAll, expect, test } from "vitest";
import { gameState } from "./data.ts";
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
    "game.update": () => player.game.update({ code, edition: "bmr" }),
    "game.setBluff": () =>
      player.game.setBluff({ code, index: 0, role: "imp" }),
    "game.addFabled": () => player.game.addFabled({ code, role: "angel" }),
    "game.removeFabled": () =>
      player.game.removeFabled({ code, role: "angel" }),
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
  await st.game.setBluff({ code, index: 0, role: "soldier" });
  await st.game.setBluff({ code, index: 1, role: "mayor" });
  await st.game.sendCharacters({ code });
  const annNotes = [
    { targetSeatId: cid, slot: null, role: "baron", name: null },
    { targetSeatId: dee, slot: null, role: "custom", name: "ann suspects" },
    { targetSeatId: null, slot: 0, role: "virgin", name: null },
  ];
  await caller("ann-id").note.setGuess({ code, seatId: cid, role: "baron" });
  await caller("ann-id").note.addReminder({
    code,
    seatId: dee,
    role: "custom",
    name: "ann suspects",
  });
  await caller("ann-id").note.setSlot({ code, index: 0, role: "virgin" });
  await caller("dee-id").note.addReminder({
    code,
    seatId: ann,
    role: "saint",
    name: "dee secret",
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
  const shared = {
    code,
    edition: "tb",
    script: null,
    fabled: [],
    otherPlayers: 0,
  };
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

  const stView = await storytellerView(code);
  const [poisoned] = stView.seats[3].reminders;
  expect(stView).toEqual({
    audience: "storyteller",
    ...shared,
    bluffs: ["soldier", "mayor", null],
    seats: [
      { ...seat(ann, 0, "Ann"), ...storytellerSeat("drunk", "chef") },
      { ...seat(bob, 1, "Bob"), ...storytellerSeat("gunslinger") },
      {
        ...seat(cid, 2, "Cid", false),
        ...storytellerSeat("imp"),
        deliveredRole: null,
      },
      {
        ...seat(dee, 3, "Dee"),
        ...storytellerSeat("empath"),
        reminders: [
          { id: poisoned.id, seatId: dee, role: "poisoner", name: "Poisoned" },
        ],
      },
    ],
  });

  const annView = await viewOf("ann-id", code);
  assert(annView.audience === "player");
  expect(annView).toEqual({
    audience: "player",
    ...shared,
    seats: publicSeats,
    seatId: ann,
    deliveredRole: "chef",
    notes: annNotes.map((note, index) => ({
      ...note,
      id: annView.notes[index].id,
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
  await caller("ann-id").note.setGuess({ code, seatId: cid, role: "baron" });
  await caller("ann-id").note.addReminder({
    code,
    seatId: bob,
    role: "custom",
    name: "liar",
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
  expect(await st.next()).toMatchObject({ seats: [], otherPlayers: 0 });
  const eve = await watch("eve-id", code);
  expect(await eve.next()).toMatchObject({
    audience: "spectator",
    otherPlayers: 0,
  });
  expect(await st.next()).toMatchObject({ otherPlayers: 1 });
  const eveAgain = await watch("eve-id", code);
  expect(await eveAgain.next()).toMatchObject({ otherPlayers: 0 });
  expect(await st.next()).toMatchObject({ otherPlayers: 1 });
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
  await expect(ann.note.clear({ code })).rejects.toMatchObject({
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
  await st.game.setBluff({ code, index: 1, role: "chef" });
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
  expect(gameState.parse(await storytellerView(copy))).toEqual(
    gameState.parse(exported),
  );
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
  await st.game.setBluff({ code, index: 0, role: "chef" });
  await st.game.setBluff({ code, index: 2, role: "monk" });
  await st.game.addFabled({ code, role: "doomsayer" });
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
  await st.game.setBluff({ code, index: 0, role: "monk" });
  await st.game.addFabled({ code, role: "doomsayer" });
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

async function sentGame() {
  const {
    code,
    ids: [ann, bob, cid],
  } = await gameWithSeats("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  await caller("ann-id").seat.claim({ code, seatId: ann });
  await caller("bob-id").seat.claim({ code, seatId: bob });
  await st.seat.update({ code, seatId: ann, set: { role: "chef" } });
  await st.seat.update({ code, seatId: bob, set: { role: "empath" } });
  await st.seat.update({ code, seatId: cid, set: { role: "imp" } });
  await st.game.sendCharacters({ code });
  return { code, ann, bob, cid };
}

test("characters go to claimed seats and claiming another seat reveals nothing", async () => {
  const { code, bob, cid } = await sentGame();
  expect(
    (await storytellerView(code)).seats.map(
      ({ deliveredRole }) => deliveredRole,
    ),
  ).toEqual(["chef", "empath", null]);
  const bobber = caller("bob-id");
  await bobber.seat.claim({ code, seatId: cid });
  expect(await viewOf("bob-id", code)).toMatchObject({
    seatId: cid,
    deliveredRole: null,
  });
  await bobber.seat.claim({ code, seatId: bob });
  expect(await viewOf("bob-id", code)).toMatchObject({
    seatId: bob,
    deliveredRole: null,
  });
  hidden(await viewOf("bob-id", code), ["chef", "empath", "imp"]);
});

test("a vacated or emptied seat hands no character to the next player", async () => {
  const { code, ann, bob } = await sentGame();
  await caller("ann-id").seat.vacate({ code, seatId: ann });
  await caller(storyteller).seat.vacate({ code, seatId: bob });
  await caller("eve-id").seat.claim({ code, seatId: ann });
  await caller("fay-id").seat.claim({ code, seatId: bob });
  for (const [playerId, seatId] of [
    ["eve-id", ann],
    ["fay-id", bob],
  ] as const) {
    const seen = await viewOf(playerId, code);
    expect(seen).toMatchObject({ seatId, deliveredRole: null });
    hidden(seen, ["chef", "empath", "imp"]);
  }
});

test("importing keeps seated players, their characters and notes", async () => {
  const { code, ann, bob, cid } = await sentGame();
  const st = caller(storyteller);
  await caller("ann-id").note.setGuess({ code, seatId: bob, role: "imp" });
  await caller("ann-id").note.addReminder({
    code,
    seatId: cid,
    role: "custom",
    name: "quiet",
  });
  await st.reminder.add({ code, seatId: bob, role: "imp", name: "Dead" });
  const before = await storytellerView(code);
  const annBefore = await viewOf("ann-id", code);
  const seatsOf = async () =>
    (await storytellerView(code)).seats.map(
      ({ id, name, claimed, deliveredRole }) => [
        id,
        name,
        claimed,
        deliveredRole,
      ],
    );
  const seatsBefore = await seatsOf();

  await st.game.importState({ code, state: before });
  expect(gameState.parse(await storytellerView(code))).toEqual(
    gameState.parse(before),
  );
  expect(await seatsOf()).toEqual(seatsBefore);
  expect(await viewOf("ann-id", code)).toEqual(annBefore);

  await st.game.importState({
    code,
    state: { ...before, seats: before.seats.slice(0, 2) },
  });
  expect(await seatsOf()).toEqual([
    [ann, "Ann", true, "chef"],
    [bob, "Bob", true, "empath"],
  ]);
  expect(await viewOf("ann-id", code)).toMatchObject({
    notes: [{ targetSeatId: bob, role: "imp", name: null }],
  });
  await st.game.importState({
    code,
    state: {
      ...before,
      seats: [
        ...before.seats.slice(0, 2),
        {
          name: "Dee",
          pronouns: "",
          role: null,
          shownRole: null,
          dead: false,
          ghostVoteUsed: false,
          reminders: [],
        },
      ],
    },
  });
  const [, , dee] = await seatsOf();
  expect(dee.slice(1)).toEqual(["Dee", false, null]);
  expect(dee[0]).not.toBe(cid);
  await expect(
    st.game.importState({
      code,
      state: {
        ...before,
        seats: Array.from({ length: 21 }, () => before.seats[0]),
      },
    }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});

test("note, bluff and fabled edits apply one at a time without losing others", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await gameWithSeats("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  const annie = caller("ann-id");
  await annie.seat.claim({ code, seatId: ann });
  await Promise.all([
    annie.note.setGuess({ code, seatId: bob, role: "imp" }),
    annie.note.setGuess({ code, seatId: cid, role: "baron" }),
    annie.note.setSlot({ code, index: 2, role: "mayor" }),
    annie.note.addReminder({ code, seatId: bob, role: "good", name: "Good" }),
    st.game.setBluff({ code, index: 0, role: "soldier" }),
    st.game.setBluff({ code, index: 2, role: "monk" }),
    st.game.addFabled({ code, role: "angel" }),
    st.game.addFabled({ code, role: "djinn" }),
  ]);
  const notesOf = async () =>
    (await viewOf("ann-id", code)) as Extract<
      Awaited<ReturnType<typeof viewOf>>,
      { audience: "player" }
    >;
  expect(
    (await notesOf()).notes
      .map(({ targetSeatId, slot, role, name }) => ({
        targetSeatId,
        slot,
        role,
        name,
      }))
      .toSorted((a, b) => a.role.localeCompare(b.role)),
  ).toEqual([
    { targetSeatId: cid, slot: null, role: "baron", name: null },
    { targetSeatId: bob, slot: null, role: "good", name: "Good" },
    { targetSeatId: bob, slot: null, role: "imp", name: null },
    { targetSeatId: null, slot: 2, role: "mayor", name: null },
  ]);
  const { bluffs, fabled } = await storytellerView(code);
  expect(bluffs).toEqual(["soldier", null, "monk"]);
  expect(fabled.toSorted()).toEqual(["angel", "djinn"]);

  await annie.note.setGuess({ code, seatId: bob, role: null });
  await annie.note.setSlot({ code, index: 2, role: "chef" });
  const reminderNote = (await notesOf()).notes.find(
    ({ name }) => name === "Good",
  );
  assert(reminderNote);
  await annie.note.removeReminder({ code, id: reminderNote.id });
  await expect(
    caller(storyteller).note.removeReminder({ code, id: reminderNote.id }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(
    (await notesOf()).notes.map(({ targetSeatId, slot, role }) => ({
      targetSeatId,
      slot,
      role,
    })),
  ).toEqual([
    { targetSeatId: cid, slot: null, role: "baron" },
    { targetSeatId: null, slot: 2, role: "chef" },
  ]);
  await st.game.removeFabled({ code, role: "angel" });
  expect((await storytellerView(code)).fabled).toEqual(["djinn"]);
  await annie.note.clear({ code });
  expect((await notesOf()).notes).toEqual([]);
});
