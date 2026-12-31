import { assert, beforeAll, expect, test, vi } from "vitest";
import { gameState } from "./data.ts";
import { type Db, openDb } from "./db.ts";
import { appRouter } from "./router.ts";

let db: Db;

beforeAll(async () => {
  db = await openDb();
  vi.useFakeTimers({ toFake: ["Date"] });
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

async function playerView(playerId: string, code: string) {
  const view = await viewOf(playerId, code);
  assert(view.audience === "player");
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

const generated = ({ id, createdAt }: { id: number; createdAt: number }) => ({
  id,
  createdAt,
});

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
  await caller(storyteller).prompt.create({
    code,
    seatId: ann,
    kind: "players",
    count: 1,
  });
  const before = await storytellerView(code);
  const player = caller("bob-id");
  const nomination = { code, id: 0 };
  const calls = {
    "game.update": () => player.game.update({ code, edition: "bmr" }),
    "game.update vote settings": () =>
      player.game.update({
        code,
        voteSpeedMs: 1000,
        voteHistoryVisible: false,
      }),
    "game.setBluff": () =>
      player.game.setBluff({ code, index: 0, role: "imp" }),
    "game.addFabled": () => player.game.addFabled({ code, role: "angel" }),
    "game.removeFabled": () =>
      player.game.removeFabled({ code, role: "angel" }),
    "game.setScript": () => player.game.setScript({ code, script: ["imp"] }),
    "game.assignRoles": () => player.game.assignRoles({ code, roles: ["imp"] }),
    "game.sendCharacters": () => player.game.sendCharacters({ code }),
    "game.importState": () => player.game.importState({ code, state: before }),
    "game.start": () => player.game.start({ code }),
    "game.nextPhase": () => player.game.nextPhase({ code }),
    "game.end": () => player.game.end({ code, winner: "good" }),
    "game.reveal": () => player.game.reveal({ code }),
    "game.newGame": () => player.game.newGame({ code }),
    "game.mark": () => player.game.mark({ code, seatId: ann }),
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
    "nomination.create for another seat": () =>
      player.nomination.create({
        code,
        nominatorSeatId: ann,
        nomineeSeatId: bob,
      }),
    "nomination.open": () => player.nomination.open(nomination),
    "nomination.reject": () => player.nomination.reject(nomination),
    "nomination.countdown": () => player.nomination.countdown(nomination),
    "nomination.startClock": () => player.nomination.startClock(nomination),
    "nomination.pause": () => player.nomination.pause(nomination),
    "nomination.resume": () => player.nomination.resume(nomination),
    "nomination.resetClock": () => player.nomination.resetClock(nomination),
    "nomination.close": () => player.nomination.close(nomination),
    "nomination.clearHistory": () => player.nomination.clearHistory({ code }),
    "vote.set on another seat": () =>
      player.vote.set({ code, nominationId: 0, seatId: ann, handUp: true }),
    "prompt.create": () =>
      player.prompt.create({ code, seatId: bob, kind: "players", count: 1 }),
    "prompt.cancel": () =>
      player.prompt.cancel({ code, id: before.prompts[0].id }),
    "prompt.answer on another seat": () =>
      player.prompt.answer({ code, id: before.prompts[0].id, seatIds: [ann] }),
    "infoCard.create": () =>
      player.infoCard.create({ code, seatId: ann, text: "Hello" }),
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
    phase: "setup",
    day: 0,
    winner: null,
    revealed: false,
    voteSpeedMs: 3000,
    voteHistoryVisible: true,
    markedSeatId: null,
    nomination: null,
    voteHistory: [],
    now: Date.now(),
  };
  const publicSeats = [
    { ...seat(ann, 0, "Ann"), role: null, shownRole: null },
    { ...seat(bob, 1, "Bob"), role: "gunslinger", shownRole: null },
    { ...seat(cid, 2, "Cid", false), role: null, shownRole: null },
    { ...seat(dee, 3, "Dee"), role: null, shownRole: null },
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
    prompts: [],
    infoCards: [],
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
    prompts: [],
    infoCards: [],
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

async function castGame() {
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
  return { code, ann, bob, cid };
}

async function sentGame() {
  const game = await castGame();
  await caller(storyteller).game.sendCharacters({ code: game.code });
  return game;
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
  const notesOf = () => playerView("ann-id", code);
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

test("players only change their own notes, even on a shared target", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await gameWithSeats("Ann", "Bob", "Cid");
  const {
    ids: [foreign],
  } = await gameWithSeats("Zed");
  const annie = caller("ann-id");
  const bobby = caller("bob-id");
  await annie.seat.claim({ code, seatId: ann });
  await bobby.seat.claim({ code, seatId: bob });
  for (const player of [annie, bobby]) {
    await player.note.setGuess({ code, seatId: cid, role: "imp" });
    await player.note.setSlot({ code, index: 0, role: "chef" });
    await player.note.addReminder({
      code,
      seatId: cid,
      role: "custom",
      name: "shifty",
    });
  }
  const notesOf = async (playerId: string) =>
    (await playerView(playerId, code)).notes;
  const bobNotes = await notesOf("bob-id");
  expect(bobNotes).toHaveLength(3);

  await annie.note.setGuess({ code, seatId: cid, role: "baron" });
  await annie.note.setSlot({ code, index: 0, role: "monk" });
  await expect(
    annie.note.removeReminder({ code, id: bobNotes[2].id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(
    annie.note.setGuess({ code, seatId: foreign, role: "imp" }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await notesOf("bob-id")).toEqual(bobNotes);

  await annie.note.clear({ code });
  expect(await notesOf("ann-id")).toEqual([]);
  expect(await notesOf("bob-id")).toEqual(bobNotes);
});

const idOf = (name: string) => `${name.toLowerCase()}-id`;

async function seatedGame(...names: string[]) {
  const game = await gameWithSeats(...names);
  for (const [index, name] of names.entries()) {
    await caller(idOf(name)).seat.claim({
      code: game.code,
      seatId: game.ids[index],
    });
  }
  return game;
}

async function dayGame(...names: string[]) {
  const game = await seatedGame(...names);
  await caller(storyteller).game.start({ code: game.code });
  await caller(storyteller).game.nextPhase({ code: game.code });
  return game;
}

async function openNominationOf(code: string) {
  const { nomination } = await storytellerView(code);
  assert(nomination);
  return nomination;
}

async function completeClock(code: string, id: number) {
  await caller(storyteller).nomination.startClock({ code, id });
  const { seats, voteSpeedMs } = await storytellerView(code);
  vi.setSystemTime(Date.now() + seats.length * voteSpeedMs);
}

async function decide(
  code: string,
  nominatorSeatId: number,
  nomineeSeatId: number,
  yes: number[],
) {
  const st = caller(storyteller);
  await st.nomination.create({ code, nominatorSeatId, nomineeSeatId });
  const { id } = await openNominationOf(code);
  for (const seatId of yes) {
    await st.vote.set({ code, nominationId: id, seatId, handUp: true });
  }
  await completeClock(code, id);
  await st.nomination.close({ code, id });
}

test("closing an execution vote spends the ghost votes of dead voters", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee],
  } = await dayGame("Ann", "Bob", "Cid", "Dee");
  const st = caller(storyteller);
  await st.seat.update({ code, seatId: ann, set: { dead: true } });
  await st.seat.update({ code, seatId: cid, set: { dead: true } });
  await st.seat.update({ code, seatId: dee, set: { role: "gunslinger" } });
  const ghostVotes = async () =>
    (await storytellerView(code)).seats.map(
      ({ ghostVoteUsed }) => ghostVoteUsed,
    );

  await decide(code, cid, dee, [ann]);
  expect(await ghostVotes()).toEqual([false, false, false, false]);
  await decide(code, bob, cid, [ann, bob]);
  expect(await ghostVotes()).toEqual([true, false, false, false]);
});

test("players nominate by day, once per day each way, and the storyteller skips those limits", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee],
  } = await seatedGame("Ann", "Bob", "Cid", "Dee");
  const st = caller(storyteller);
  const nominate = (name: string, nomineeSeatId: number) =>
    caller(idOf(name)).nomination.create({ code, nomineeSeatId });
  const reject = async () =>
    st.nomination.reject({ code, id: (await openNominationOf(code)).id });

  await expect(nominate("Ann", bob)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await st.game.start({ code });
  await expect(nominate("Ann", bob)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(
    st.nomination.create({ code, nominatorSeatId: ann, nomineeSeatId: bob }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await st.game.nextPhase({ code });
  await expect(nominate("Eve", bob)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });

  await nominate("Ann", bob);
  expect(await openNominationOf(code)).toMatchObject({
    nominatorSeatId: ann,
    nomineeSeatId: bob,
    kind: "execution",
    status: "pending",
  });
  await expect(nominate("Cid", dee)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(
    st.nomination.create({ code, nominatorSeatId: cid, nomineeSeatId: dee }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await reject();

  await nominate("Ann", bob);
  const { id } = await openNominationOf(code);
  await st.nomination.open({ code, id });
  await completeClock(code, id);
  await st.nomination.close({ code, id });
  await expect(nominate("Ann", cid)).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(nominate("Cid", bob)).rejects.toMatchObject({
    code: "CONFLICT",
  });

  await st.seat.update({ code, seatId: dee, set: { role: "gunslinger" } });
  await nominate("Ann", dee);
  expect(await openNominationOf(code)).toMatchObject({
    nominatorSeatId: ann,
    kind: "exile",
  });
  await reject();
  await st.seat.update({ code, seatId: cid, set: { dead: true } });
  await expect(nominate("Cid", ann)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await nominate("Cid", dee);
  await reject();

  await st.nomination.create({
    code,
    nominatorSeatId: ann,
    nomineeSeatId: bob,
  });
  expect(await openNominationOf(code)).toMatchObject({
    nominatorSeatId: ann,
    nomineeSeatId: bob,
    status: "voting",
  });
  await reject();
  await st.game.nextPhase({ code });
  await st.game.nextPhase({ code });
  await nominate("Ann", cid);
});

test("players raise their own hand until the clock locks their seat", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee],
  } = await dayGame("Ann", "Bob", "Cid", "Dee");
  const st = caller(storyteller);
  await st.game.update({ code, voteSpeedMs: 1000 });
  await caller("ann-id").nomination.create({ code, nomineeSeatId: bob });
  const { id } = await openNominationOf(code);
  const vote = (name: string, seatId: number, handUp = true) =>
    caller(idOf(name)).vote.set({ code, nominationId: id, seatId, handUp });
  const hands = async () => (await openNominationOf(code)).handsUp;

  await expect(vote("Cid", cid)).rejects.toMatchObject({ code: "CONFLICT" });
  await st.nomination.open({ code, id });
  await expect(vote("Cid", dee)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await st.seat.update({
    code,
    seatId: ann,
    set: { dead: true, ghostVoteUsed: true },
  });
  await expect(vote("Ann", ann)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await st.seat.update({ code, seatId: ann, set: { ghostVoteUsed: false } });
  await vote("Ann", ann);
  await vote("Cid", cid);
  await vote("Dee", dee);
  expect(await hands()).toEqual([ann, cid, dee]);

  const start = Date.now();
  await st.nomination.startClock({ code, id });
  vi.setSystemTime(start + 999);
  await vote("Cid", cid, false);
  vi.setSystemTime(start + 1000);
  await expect(vote("Cid", cid)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await st.vote.set({ code, nominationId: id, seatId: cid, handUp: true });

  vi.setSystemTime(start + 1500);
  await st.nomination.pause({ code, id });
  vi.setSystemTime(start + 9000);
  await vote("Dee", dee, false);
  await st.nomination.resume({ code, id });
  vi.setSystemTime(start + 9499);
  await vote("Dee", dee);
  vi.setSystemTime(start + 9500);
  await expect(vote("Dee", dee, false)).rejects.toMatchObject({
    code: "FORBIDDEN",
  });

  await vote("Ann", ann, false);
  await st.seat.update({ code, seatId: ann, set: { ghostVoteUsed: true } });
  await expect(vote("Ann", ann)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await st.vote.set({ code, nominationId: id, seatId: ann, handUp: true });
  expect(await hands()).toEqual([ann, cid, dee]);

  await st.nomination.reject({ code, id });
  await st.seat.update({ code, seatId: dee, set: { role: "gunslinger" } });
  await st.nomination.create({
    code,
    nominatorSeatId: cid,
    nomineeSeatId: dee,
  });
  const exile = await openNominationOf(code);
  await caller("ann-id").vote.set({
    code,
    nominationId: exile.id,
    seatId: ann,
    handUp: true,
  });
  expect(await hands()).toEqual([ann]);
});

test("clock controls count down, start, pause, resume and reset", async () => {
  const {
    code,
    ids: [ann, bob],
  } = await dayGame("Ann", "Bob");
  const st = caller(storyteller);
  await caller("ann-id").nomination.create({ code, nomineeSeatId: bob });
  const { id } = await openNominationOf(code);
  for (const call of [st.nomination.startClock, st.nomination.close]) {
    await expect(call({ code, id })).rejects.toMatchObject({
      code: "CONFLICT",
    });
  }
  await st.nomination.open({ code, id });
  await expect(st.nomination.open({ code, id })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await st.vote.set({ code, nominationId: id, seatId: ann, handUp: true });
  const clock = async () => (await openNominationOf(code)).clock;
  const now = Date.now();
  expect(await clock()).toEqual({
    seats: 2,
    nominee: 1,
    startedAt: null,
    pausedAt: null,
    speed: 3000,
  });
  await expect(st.nomination.pause({ code, id })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(st.nomination.resume({ code, id })).rejects.toMatchObject({
    code: "CONFLICT",
  });

  await st.nomination.countdown({ code, id });
  expect(await clock()).toMatchObject({
    startedAt: now + 4000,
    pausedAt: null,
  });
  vi.setSystemTime(now + 5000);
  await st.nomination.pause({ code, id });
  expect(await clock()).toMatchObject({
    startedAt: now + 4000,
    pausedAt: now + 5000,
  });
  await expect(st.nomination.pause({ code, id })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  vi.setSystemTime(now + 8000);
  await st.nomination.resume({ code, id });
  expect(await clock()).toMatchObject({
    startedAt: now + 7000,
    pausedAt: null,
  });
  vi.setSystemTime(now + 9000);
  await st.nomination.pause({ code, id });
  await st.nomination.startClock({ code, id });
  expect(await clock()).toMatchObject({
    startedAt: now + 9000,
    pausedAt: null,
  });
  await st.nomination.resetClock({ code, id });
  expect(await openNominationOf(code)).toMatchObject({
    clock: { startedAt: null, pausedAt: null },
    handsUp: [ann],
  });
});

test("the vote speed has a floor and stays fixed while a clock runs", async () => {
  const {
    code,
    ids: [ann, bob],
  } = await dayGame("Ann", "Bob");
  const st = caller(storyteller);
  await expect(
    st.game.update({ code, voteSpeedMs: 499 }),
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  await st.game.update({ code, voteSpeedMs: 500 });
  await st.nomination.create({
    code,
    nominatorSeatId: ann,
    nomineeSeatId: bob,
  });
  const { id } = await openNominationOf(code);
  await st.game.update({ code, voteSpeedMs: 1500 });
  await st.nomination.countdown({ code, id });
  await expect(
    st.game.update({ code, voteSpeedMs: 2000 }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await st.game.update({ code, voteHistoryVisible: false });
  await st.nomination.resetClock({ code, id });
  await st.game.update({ code, voteSpeedMs: 2000 });
  expect(await storytellerView(code)).toMatchObject({
    voteSpeedMs: 2000,
    voteHistoryVisible: false,
    nomination: { clock: { speed: 2000 } },
  });
});

test("closing a finished clock stores the majority and an early close rejects", async () => {
  const {
    code,
    ids: [ann, bob, cid, dee, eve],
  } = await dayGame("Ann", "Bob", "Cid", "Dee", "Eve");
  const st = caller(storyteller);
  await st.seat.update({ code, seatId: eve, set: { dead: true } });
  await st.nomination.create({
    code,
    nominatorSeatId: ann,
    nomineeSeatId: bob,
  });
  const early = await openNominationOf(code);
  expect(early).toMatchObject({ kind: "execution", majority: 2 });
  await st.nomination.startClock({ code, id: early.id });
  vi.setSystemTime(Date.now() + 4 * 3000);
  await st.nomination.close({ code, id: early.id });
  expect(await storytellerView(code)).toMatchObject({
    nomination: null,
    voteHistory: [],
  });

  await decide(code, cid, dee, [eve, ann]);
  await st.seat.update({ code, seatId: dee, set: { role: "gunslinger" } });
  await st.nomination.create({
    code,
    nominatorSeatId: ann,
    nomineeSeatId: dee,
  });
  expect(await openNominationOf(code)).toMatchObject({
    kind: "exile",
    majority: 3,
  });
  const { id } = await openNominationOf(code);
  await completeClock(code, id);
  await st.nomination.close({ code, id });

  const { voteHistory } = await storytellerView(code);
  expect(voteHistory).toEqual([
    {
      ...generated(voteHistory[0]),
      nominatorSeatId: cid,
      nominator: "Cid",
      nomineeSeatId: dee,
      nominee: "Dee",
      kind: "execution",
      majority: 2,
      yes: 2,
      voters: ["Ann", "Eve"],
    },
    {
      ...generated(voteHistory[1]),
      id,
      nominatorSeatId: ann,
      nominator: "Ann",
      nomineeSeatId: dee,
      nominee: "Dee",
      kind: "exile",
      majority: 3,
      yes: 0,
      voters: [],
    },
  ]);
});

test("the block follows the highest vote today that met its majority", async () => {
  const {
    code,
    ids: [a, b, c, d, e],
  } = await dayGame("A", "B", "C", "D", "E");
  const st = caller(storyteller);
  const marked = async () => (await storytellerView(code)).markedSeatId;

  await decide(code, a, b, [a, b, c]);
  expect(await marked()).toBe(b);
  await decide(code, b, c, [a, b]);
  expect(await marked()).toBe(b);
  await decide(code, c, d, [a, b, c]);
  expect(await marked()).toBeNull();
  await decide(code, d, e, [a, b, c, d]);
  expect(await marked()).toBe(e);
  await decide(code, e, a, [a, b, c]);
  expect(await marked()).toBe(e);
  await st.seat.update({ code, seatId: c, set: { role: "gunslinger" } });
  await decide(code, a, c, [a, b, c, d, e]);
  expect(await marked()).toBe(e);
  await decide(code, b, d, [a, b, c, d]);
  expect(await marked()).toBeNull();

  await st.game.nextPhase({ code });
  await st.game.nextPhase({ code });
  await decide(code, a, b, [a, b]);
  expect(await marked()).toBeNull();
  await st.seat.update({ code, seatId: d, set: { dead: true } });
  await st.seat.update({ code, seatId: e, set: { dead: true } });
  await decide(code, b, a, [a, b]);
  expect(await marked()).toBe(a);
});

test("starting delivers characters and phases go night, day, night", async () => {
  const { code, bob } = await castGame();
  const st = caller(storyteller);
  await expect(st.game.nextPhase({ code })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(st.game.end({ code, winner: "good" })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await st.game.start({ code });
  const started = await storytellerView(code);
  expect(started).toMatchObject({ phase: "night", day: 1 });
  expect(started.seats.map(({ deliveredRole }) => deliveredRole)).toEqual([
    "chef",
    "empath",
    null,
  ]);
  expect(await playerView("bob-id", code)).toMatchObject({
    seatId: bob,
    deliveredRole: "empath",
  });
  await expect(st.game.start({ code })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  const steps = [];
  for (let step = 0; step < 3; step++) {
    await st.game.nextPhase({ code });
    const { phase, day } = await storytellerView(code);
    steps.push({ phase, day });
  }
  expect(steps).toEqual([
    { phase: "day", day: 1 },
    { phase: "night", day: 2 },
    { phase: "day", day: 2 },
  ]);
});

test("a new day clears the mark and every phase change rejects the open nomination", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await dayGame("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  await st.game.mark({ code, seatId: bob });
  await caller("ann-id").nomination.create({ code, nomineeSeatId: bob });
  await st.game.nextPhase({ code });
  expect(await storytellerView(code)).toMatchObject({
    phase: "night",
    day: 2,
    markedSeatId: bob,
    nomination: null,
    voteHistory: [],
  });
  await st.game.nextPhase({ code });
  expect(await storytellerView(code)).toMatchObject({
    phase: "day",
    day: 2,
    markedSeatId: null,
  });
  await st.game.mark({ code, seatId: cid });
  expect((await storytellerView(code)).markedSeatId).toBe(cid);
  await st.game.mark({ code, seatId: null });
  expect((await storytellerView(code)).markedSeatId).toBeNull();

  await caller("bob-id").nomination.create({ code, nomineeSeatId: ann });
  await st.nomination.open({ code, id: (await openNominationOf(code)).id });
  await st.game.end({ code, winner: "evil" });
  expect(await storytellerView(code)).toMatchObject({
    phase: "ended",
    winner: "evil",
    nomination: null,
    voteHistory: [],
  });
  await expect(st.game.nextPhase({ code })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(st.game.end({ code, winner: "good" })).rejects.toMatchObject({
    code: "CONFLICT",
  });
});

test("revealing after the end shows every role and shown role to players and spectators", async () => {
  const { code, ann } = await sentGame();
  const st = caller(storyteller);
  await st.seat.update({ code, seatId: ann, set: { role: "drunk" } });
  await st.seat.update({ code, seatId: ann, set: { shownRole: "chef" } });
  hidden(await viewOf("bob-id", code), ["drunk", "imp"]);
  await expect(st.game.reveal({ code })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await st.game.start({ code });
  await expect(st.game.reveal({ code })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await st.game.end({ code, winner: "evil" });
  await st.game.reveal({ code });
  for (const playerId of ["bob-id", "eve-id"]) {
    const seen = await viewOf(playerId, code);
    expect(seen.revealed).toBe(true);
    expect(seen.seats.map(({ role, shownRole }) => [role, shownRole])).toEqual([
      ["drunk", "chef"],
      ["empath", null],
      ["imp", null],
    ]);
  }
});

test("a new game keeps seats and players and resets everything else", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await dayGame("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  await st.seat.update({ code, seatId: ann, set: { role: "imp" } });
  await st.seat.update({
    code,
    seatId: bob,
    set: { role: "chef", dead: true, ghostVoteUsed: true },
  });
  await st.reminder.add({ code, seatId: cid, role: "imp", name: "Dead" });
  await decide(code, ann, cid, [ann, cid]);
  await st.prompt.create({ code, seatId: ann, kind: "players", count: 1 });
  await st.infoCard.create({ code, seatId: ann, text: "You are the demon" });
  await st.game.end({ code, winner: "good" });
  await st.game.reveal({ code });
  expect(await storytellerView(code)).toMatchObject({
    markedSeatId: cid,
    voteHistory: [{ nomineeSeatId: cid }],
    prompts: [{ seatId: ann }],
    infoCards: [{ seatId: ann }],
  });

  await st.game.newGame({ code });
  const cleared = {
    role: null,
    shownRole: null,
    deliveredRole: null,
    dead: false,
    ghostVoteUsed: false,
    claimed: true,
    reminders: [],
  };
  expect(await storytellerView(code)).toMatchObject({
    phase: "setup",
    day: 0,
    winner: null,
    revealed: false,
    markedSeatId: null,
    nomination: null,
    voteHistory: [],
    prompts: [],
    infoCards: [],
    seats: [
      { id: ann, name: "Ann", ...cleared },
      { id: bob, name: "Bob", ...cleared },
      { id: cid, name: "Cid", ...cleared },
    ],
  });
  expect(await playerView("ann-id", code)).toMatchObject({
    seatId: ann,
    deliveredRole: null,
  });
});

test("players see only their own prompts and info cards, spectators none", async () => {
  const {
    code,
    ids: [ann, bob],
  } = await seatedGame("Ann", "Bob");
  const st = caller(storyteller);
  await st.prompt.create({ code, seatId: ann, kind: "players", count: 2 });
  await st.prompt.create({ code, seatId: bob, kind: "characters", count: 1 });
  await st.infoCard.create({
    code,
    seatId: ann,
    text: "ann first",
    seatIds: [bob],
    number: 2,
  });
  await st.infoCard.create({
    code,
    seatId: bob,
    text: "bob secret",
    roles: ["imp"],
    yes: true,
  });
  await st.infoCard.create({ code, seatId: ann, yes: false });
  await expect(st.infoCard.create({ code, seatId: ann })).rejects.toMatchObject(
    { code: "BAD_REQUEST" },
  );

  const { prompts, infoCards } = await storytellerView(code);
  const unanswered = { seatIds: null, roles: null, seen: false };
  expect(prompts).toEqual([
    {
      ...generated(prompts[0]),
      ...unanswered,
      seatId: ann,
      kind: "players",
      count: 2,
    },
    {
      ...generated(prompts[1]),
      ...unanswered,
      seatId: bob,
      kind: "characters",
      count: 1,
    },
  ]);
  const blank = {
    text: null,
    seatIds: [],
    roles: [],
    number: null,
    yes: null,
    seen: false,
  };
  expect(infoCards).toEqual([
    {
      ...generated(infoCards[0]),
      ...blank,
      seatId: ann,
      text: "ann first",
      seatIds: [bob],
      number: 2,
    },
    {
      ...generated(infoCards[1]),
      ...blank,
      seatId: bob,
      text: "bob secret",
      roles: ["imp"],
      yes: true,
    },
    { ...generated(infoCards[2]), ...blank, seatId: ann, yes: false },
  ]);
  const annView = await playerView("ann-id", code);
  expect(annView.prompts).toEqual([prompts[0]]);
  expect(annView.infoCards).toEqual([infoCards[0], infoCards[2]]);
  hidden(annView, ["bob secret", "characters"]);
  const spectatorView = await viewOf("eve-id", code);
  expect(spectatorView).not.toHaveProperty("prompts");
  expect(spectatorView).not.toHaveProperty("infoCards");
  hidden(spectatorView, ["ann first", "bob secret"]);

  await expect(
    caller(storyteller).infoCard.see({ code, id: infoCards[0].id }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    caller("bob-id").infoCard.see({ code, id: infoCards[0].id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await caller("ann-id").infoCard.see({ code, id: infoCards[0].id });
  expect(
    (await storytellerView(code)).infoCards.map(({ seen }) => seen),
  ).toEqual([true, false, false]);
});

test("prompt answers need exactly the asked number of distinct known items", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await seatedGame("Ann", "Bob", "Cid");
  const {
    ids: [foreign],
  } = await gameWithSeats("Zed");
  const st = caller(storyteller);
  await st.game.setScript({
    code,
    script: [
      "imp",
      "chef",
      {
        id: "lamplighter",
        name: "Lamplighter",
        team: "outsider",
        ability: "You might die.",
      },
    ],
  });
  await st.prompt.create({ code, seatId: ann, kind: "players", count: 2 });
  await st.prompt.create({ code, seatId: ann, kind: "characters", count: 2 });
  const [players, characters] = (await storytellerView(code)).prompts;
  const annie = caller("ann-id");
  expect(players.seen).toBe(false);
  await expect(st.prompt.see({ code, id: players.id })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(
    caller("bob-id").prompt.see({ code, id: players.id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await annie.prompt.see({ code, id: players.id });
  expect((await storytellerView(code)).prompts).toMatchObject([
    { id: players.id, seen: true },
    { id: characters.id, seen: false },
  ]);
  const invalid = {
    "too few": () =>
      annie.prompt.answer({ code, id: players.id, seatIds: [bob] }),
    "too many": () =>
      annie.prompt.answer({ code, id: players.id, seatIds: [ann, bob, cid] }),
    repeated: () =>
      annie.prompt.answer({ code, id: players.id, seatIds: [bob, bob] }),
    "another game's seat": () =>
      annie.prompt.answer({ code, id: players.id, seatIds: [bob, foreign] }),
    "characters for players": () =>
      annie.prompt.answer({ code, id: players.id, roles: ["imp", "chef"] }),
    "players for characters": () =>
      annie.prompt.answer({ code, id: characters.id, seatIds: [ann, bob] }),
    "an unknown role": () =>
      annie.prompt.answer({ code, id: characters.id, roles: ["imp", "nope"] }),
  };
  for (const [name, call] of Object.entries(invalid)) {
    await expect(call(), name).rejects.toMatchObject({ code: "BAD_REQUEST" });
  }
  await expect(
    caller("bob-id").prompt.answer({
      code,
      id: players.id,
      seatIds: [ann, cid],
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });

  await annie.prompt.answer({ code, id: players.id, seatIds: [bob, cid] });
  await expect(
    annie.prompt.answer({ code, id: players.id, seatIds: [cid, bob] }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
  await st.prompt.answer({ code, id: players.id, seatIds: [cid, ann] });
  await annie.prompt.answer({
    code,
    id: characters.id,
    roles: ["lamplighter", "chef"],
  });
  expect((await playerView("ann-id", code)).prompts).toMatchObject([
    { id: players.id, seatIds: [cid, ann], roles: null },
    { id: characters.id, seatIds: null, roles: ["lamplighter", "chef"] },
  ]);

  await expect(
    st.prompt.cancel({ code, id: players.id }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await st.prompt.create({ code, seatId: ann, kind: "players", count: 1 });
  const pending = (await storytellerView(code)).prompts[2];
  await st.prompt.cancel({ code, id: pending.id });
  expect((await playerView("ann-id", code)).prompts).toMatchObject([
    { id: players.id },
    { id: characters.id },
  ]);
});

test("vote history lists closed votes, for players only when allowed", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await dayGame("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  await decide(code, ann, bob, [ann, cid]);
  await decide(code, bob, cid, [bob]);
  await st.nomination.create({
    code,
    nominatorSeatId: cid,
    nomineeSeatId: ann,
  });
  const historyOf = async (playerId: string) =>
    (await viewOf(playerId, code)).voteHistory;
  const history = await historyOf(storyteller);
  const entry = (
    index: number,
    nominatorSeatId: number,
    nominator: string,
    nomineeSeatId: number,
    nominee: string,
    voters: string[],
  ) => ({
    ...generated(history[index]),
    nominatorSeatId,
    nominator,
    nomineeSeatId,
    nominee,
    kind: "execution",
    majority: 2,
    yes: voters.length,
    voters,
  });
  expect(history).toEqual([
    entry(0, ann, "Ann", bob, "Bob", ["Ann", "Cid"]),
    entry(1, bob, "Bob", cid, "Cid", ["Bob"]),
  ]);
  for (const playerId of ["ann-id", "eve-id"]) {
    expect(await historyOf(playerId)).toEqual(history);
  }

  await st.game.update({ code, voteHistoryVisible: false });
  expect(await historyOf(storyteller)).toEqual(history);
  expect(await historyOf("ann-id")).toEqual([]);
  expect(await historyOf("eve-id")).toEqual([]);

  await st.nomination.clearHistory({ code });
  expect(await storytellerView(code)).toMatchObject({
    voteHistory: [],
    nomination: { nominatorSeatId: cid, nomineeSeatId: ann },
  });
});

test("seats cannot be added, removed or reordered during a vote", async () => {
  const {
    code,
    ids: [ann, bob, cid],
  } = await dayGame("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  await caller("ann-id").nomination.create({ code, nomineeSeatId: bob });
  await st.seat.add({ code, name: "Dee" });
  const { id } = await openNominationOf(code);
  await st.nomination.open({ code, id });
  const before = await storytellerView(code);
  const calls = {
    "seat.add": () => st.seat.add({ code, name: "Eve" }),
    "seat.remove": () => st.seat.remove({ code, seatId: cid }),
    "seat.move": () => st.seat.move({ code, seatId: ann, position: 2 }),
    "seat.swap": () => st.seat.swap({ code, seatId: ann, otherSeatId: bob }),
    "seat.randomize": () => st.seat.randomize({ code }),
    "seat.removeAll": () => st.seat.removeAll({ code }),
    "game.importState": () => st.game.importState({ code, state: before }),
  };
  for (const [name, call] of Object.entries(calls)) {
    await expect(call(), name).rejects.toMatchObject({ code: "CONFLICT" });
  }
  expect(await storytellerView(code)).toEqual(before);
  await st.nomination.reject({ code, id });
  await st.seat.move({ code, seatId: ann, position: 2 });
  expect((await storytellerView(code)).seats.map(({ id }) => id)).toEqual([
    bob,
    cid,
    ann,
    before.seats[3].id,
  ]);
});

async function seatWithHistory() {
  const {
    code,
    ids: [ann, bob, cid],
  } = await seatedGame("Ann", "Bob", "Cid");
  const st = caller(storyteller);
  const annie = caller("ann-id");
  await st.seat.update({ code, seatId: ann, set: { role: "chef" } });
  await st.game.sendCharacters({ code });
  await st.prompt.create({ code, seatId: ann, kind: "players", count: 1 });
  await st.infoCard.create({ code, seatId: ann, text: "for ann only" });
  const [prompt] = (await storytellerView(code)).prompts;
  await annie.prompt.answer({ code, id: prompt.id, seatIds: [cid] });
  await annie.note.setGuess({ code, seatId: cid, role: "imp" });
  await caller("cid-id").note.addReminder({
    code,
    seatId: ann,
    role: "custom",
    name: "watch ann",
  });
  const cidNotes = (await playerView("cid-id", code)).notes;
  return { code, ann, bob, cidNotes };
}

async function expectClean(code: string, playerId: string, seatId: number) {
  expect(await playerView(playerId, code)).toMatchObject({
    seatId,
    deliveredRole: null,
    notes: [],
    prompts: [],
    infoCards: [],
  });
  expect(await storytellerView(code)).toMatchObject({
    prompts: [],
    infoCards: [],
  });
}

test("a player taking over a vacated seat gets none of its old notes, prompts or cards", async () => {
  const { code, ann, cidNotes } = await seatWithHistory();
  await caller("ann-id").seat.vacate({ code, seatId: ann });
  await caller("bob-id").seat.claim({ code, seatId: ann });
  await expectClean(code, "bob-id", ann);
  expect((await playerView("cid-id", code)).notes).toEqual(cidNotes);
  hidden(await viewOf("bob-id", code), ["for ann only"]);
});

test("a newcomer to a seat the storyteller emptied starts clean", async () => {
  const { code, ann, cidNotes } = await seatWithHistory();
  await caller(storyteller).seat.vacate({ code, seatId: ann });
  await caller("eve-id").seat.claim({ code, seatId: ann });
  await expectClean(code, "eve-id", ann);
  expect((await playerView("cid-id", code)).notes).toEqual(cidNotes);
});

test("claiming the seat you already hold keeps its character, notes, prompts and cards", async () => {
  const { code, ann } = await seatWithHistory();
  const before = await playerView("ann-id", code);
  expect(before).toMatchObject({ deliveredRole: "chef" });
  expect([
    before.notes.length,
    before.prompts.length,
    before.infoCards.length,
  ]).toEqual([1, 1, 1]);
  await caller("ann-id").seat.claim({ code, seatId: ann });
  expect(await playerView("ann-id", code)).toEqual(before);
});
