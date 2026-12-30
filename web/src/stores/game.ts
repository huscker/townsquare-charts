import type { inferRouterOutputs } from "@trpc/server";
import type { Unsubscribable } from "@trpc/server/observable";
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import { ZodError } from "zod";
import editionsJson from "../../../data/editions.json";
import fabledJson from "../../../data/fabled.json";
import jinxesJson from "../../../data/hatred.json";
import rolesJson from "../../../data/roles.json";
import { clean, type Script } from "../../../server/src/data.ts";
import type { AppRouter } from "../../../server/src/router.ts";
import { icons } from "../assets.ts";
import { i18n } from "../i18n/index.ts";
import { trpc } from "../trpc.ts";
import { useUiStore } from "./ui.ts";

export type View =
  inferRouterOutputs<AppRouter>["game"]["watch"] extends AsyncIterable<infer T>
    ? T
    : never;

export type Role = {
  id: string;
  name: string;
  team: string;
  ability: string;
  edition?: string;
  firstNight?: number;
  firstNightReminder?: string;
  otherNight?: number;
  otherNightReminder?: string;
  reminders: string[];
  remindersGlobal?: string[];
  setup?: boolean;
  name_ru?: string;
  ability_ru?: string;
  reminders_ru?: string[];
  remindersGlobal_ru?: string[];
  image?: string;
  imageAlt?: string;
};

type Edition = {
  id: string;
  name?: string;
  author?: string;
  logo?: string;
  isOfficial?: boolean;
  roles: string[];
};

type Reminder = { id: number; role: string; name: string };

export type Player = {
  id: number;
  name: string;
  pronouns: string;
  dead: boolean;
  ghostVoteUsed: boolean;
  claimed: boolean;
  you: boolean;
  role?: Role;
  shownRole?: Role;
  delivered: boolean;
  reminders: Reminder[];
};

const byId = (roles: Role[]) =>
  new Map(roles.map((role) => [role.id, role] as const));

const editions: Edition[] = editionsJson;
const officialRoles: Role[] = rolesJson;
const officialFabled: Role[] = fabledJson;
const official = byId([...officialRoles, ...officialFabled]);
const teamIcons: Partial<Record<string, string>> = {
  townsfolk: "good",
  outsider: "outsider",
  minion: "minion",
  demon: "evil",
  fabled: "fabled",
};
const jinxes = new Map(
  jinxesJson.map(({ id, hatred }) => [
    clean(id),
    new Map(hatred.map((jinx) => [clean(jinx.id), jinx.reason])),
  ]),
);

function customRole(role: Exclude<Script["roles"][number], string>): Role {
  return {
    ...role,
    edition: "custom",
    imageAlt: teamIcons[role.team] ?? "custom",
  };
}

export async function alertInvalid(
  prefix: string,
  reason: string,
  action: () => Promise<void>,
) {
  try {
    await action();
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof ZodError)) {
      throw error;
    }
    alert(prefix + (error instanceof SyntaxError ? error.message : reason));
  }
}

export const useGameStore = defineStore("game", () => {
  const code = ref("");
  const view = shallowRef<View>();
  const isReconnecting = ref(false);
  let subscription: Unsubscribable | undefined;

  const isStoryteller = computed(() => view.value?.audience === "storyteller");
  const notes = computed(() =>
    view.value?.audience === "player" ? view.value.notes : [],
  );

  const edition = computed<Edition>(
    () =>
      editions.find(({ id }) => id === (view.value?.edition ?? "tb")) ?? {
        ...view.value?.script?.meta,
        id: "custom",
        roles: [],
      },
  );
  const scriptRoles = computed(() =>
    view.value?.script?.roles.flatMap((entry) =>
      typeof entry === "string"
        ? (official.get(entry) ?? [])
        : customRole(entry),
    ),
  );
  const roles = computed(() =>
    byId(
      (
        scriptRoles.value ??
        officialRoles.filter(
          (role) =>
            role.edition === edition.value.id ||
            edition.value.roles.includes(role.id),
        )
      )
        .filter(({ team }) => team !== "fabled")
        .toSorted((a, b) => b.team.localeCompare(a.team)),
    ),
  );
  const fabledRoles = computed(() =>
    byId([
      ...(scriptRoles.value ?? []).filter(({ team }) => team === "fabled"),
      ...officialFabled,
    ]),
  );
  const rolesByTeam = computed(() =>
    Object.groupBy(
      [...roles.value.values()].filter(({ team }) => team !== "traveler"),
      ({ team }) => team,
    ),
  );
  const otherTravelers = computed(() =>
    byId(
      officialRoles.filter(
        (role) => role.team === "traveler" && !roles.value.has(role.id),
      ),
    ),
  );
  const jinxed = computed(() =>
    [...roles.value.values()].flatMap((first) =>
      [...(jinxes.get(first.id) ?? [])].flatMap(([id, reason]) => {
        const second = roles.value.get(id);
        return second ? [{ first, second, reason }] : [];
      }),
    ),
  );

  function role(id: string): Role;
  function role(id: string | null): Role | undefined;
  function role(id: string | null) {
    if (id === null) return undefined;
    return (
      roles.value.get(id) ??
      fabledRoles.value.get(id) ??
      official.get(id) ?? {
        id,
        name: id,
        team: "",
        ability: "",
        reminders: [],
        imageAlt: id in icons ? id : "custom",
      }
    );
  }

  function localize(definition: Role, field: "name" | "ability") {
    return (
      (i18n.global.locale.value === "ru" &&
        definition[`${field}_ru` as const]) ||
      definition[field]
    );
  }

  function reminderName({ role: id, name }: { role: string; name: string }) {
    if (id === "custom") return name;
    if (id === "good" || id === "evil") {
      return i18n.global.t(`modals.reminder.${id}`);
    }
    const definition = role(id);
    const translated = (["reminders", "remindersGlobal"] as const)
      .map(
        (field) =>
          definition[`${field}_ru` as const]?.[
            definition[field]?.indexOf(name) ?? -1
          ],
      )
      .find(Boolean);
    return (i18n.global.locale.value === "ru" && translated) || name;
  }

  const players = computed<Player[]>(() => {
    const current = view.value;
    if (current?.audience === "storyteller") {
      return current.seats.map((seat) => ({
        ...seat,
        you: false,
        role: role(seat.role),
        shownRole: role(seat.shownRole),
        delivered:
          seat.deliveredRole !== null &&
          seat.deliveredRole === (seat.shownRole ?? seat.role),
      }));
    }
    const own = current?.audience === "player" ? current : undefined;
    return (current?.seats ?? []).map((seat) => {
      const guess = notes.value.find(
        (note) => note.targetSeatId === seat.id && note.name === null,
      );
      return {
        ...seat,
        you: seat.id === own?.seatId,
        role: role(
          seat.id === own?.seatId
            ? (own.deliveredRole ?? seat.role)
            : (seat.role ?? guess?.role ?? null),
        ),
        shownRole: role(seat.shownRole),
        delivered: false,
        reminders: notes.value.flatMap((note) =>
          note.targetSeatId === seat.id && note.name !== null
            ? [{ ...note, name: note.name }]
            : [],
        ),
      };
    });
  });
  const bluffs = computed(() => {
    const current = view.value;
    if (current?.audience === "storyteller") {
      return current.bluffs.map((id) => role(id));
    }
    return [0, 1, 2].map((slot) =>
      role(notes.value.find((note) => note.slot === slot)?.role ?? null),
    );
  });
  const fabled = computed(() =>
    (view.value?.fabled ?? []).map((id) => role(id)),
  );
  const nonTravelers = computed(() =>
    Math.min(
      players.value.filter(({ role }) => role?.team !== "traveler").length,
      15,
    ),
  );
  const nightOrder = computed(() => {
    const inPlay = [...players.value.map(({ role }) => role), ...fabled.value];
    const rank = (night: "firstNight" | "otherNight") => {
      const order = [
        ...new Set([0, ...inPlay.map((role) => role?.[night] ?? 0)]),
      ].toSorted((a, b) => a - b);
      return (role?: Role) => order.indexOf(role?.[night] ?? 0);
    };
    const first = rank("firstNight");
    const other = rank("otherNight");
    return (role?: Role) => ({ first: first(role), other: other(role) });
  });

  function watchGame(gameCode: string) {
    code.value = gameCode;
    location.hash = gameCode;
    subscription = trpc.game.watch.subscribe(
      { code: gameCode },
      {
        onData: (next) => {
          view.value = next;
        },
        onConnectionStateChange: ({ state }) => {
          isReconnecting.value = state === "connecting";
        },
        onError: (error) => {
          alert(
            error.data?.code === "NOT_FOUND"
              ? i18n.global.t("menu.session.gameNotFound")
              : error.message,
          );
          leave();
        },
      },
    );
  }

  function start(gameCode: string) {
    useUiStore().isPublic = false;
    watchGame(gameCode);
  }

  async function host() {
    start((await trpc.game.create.mutate()).code);
  }

  function join(gameCode: string) {
    start(clean(gameCode));
  }

  function leave() {
    subscription?.unsubscribe();
    code.value = "";
    view.value = undefined;
    location.hash = "";
  }

  const mutate =
    <I extends { code: string }, O>(procedure: {
      mutate: (input: I) => Promise<O>;
    }) =>
    (input: Omit<I, "code">) =>
      procedure.mutate({ ...input, code: code.value } as I);

  const addSeat = mutate(trpc.seat.add);
  const removeSeat = mutate(trpc.seat.remove);
  const updateSeat = mutate(trpc.seat.update);
  const moveSeat = mutate(trpc.seat.move);
  const swapSeats = mutate(trpc.seat.swap);
  const randomize = mutate(trpc.seat.randomize);
  const removeAll = mutate(trpc.seat.removeAll);
  const clearSeatRoles = mutate(trpc.seat.clearRoles);
  const claim = mutate(trpc.seat.claim);
  const vacate = mutate(trpc.seat.vacate);
  const setPronouns = mutate(trpc.seat.setPronouns);
  const setGuess = mutate(trpc.note.setGuess);
  const setSlot = mutate(trpc.note.setSlot);
  const addNoteReminder = mutate(trpc.note.addReminder);
  const removeNoteReminder = mutate(trpc.note.removeReminder);
  const clearNotes = mutate(trpc.note.clear);
  const addSeatReminder = mutate(trpc.reminder.add);
  const removeSeatReminder = mutate(trpc.reminder.remove);
  const update = mutate(trpc.game.update);
  const setStorytellerBluff = mutate(trpc.game.setBluff);
  const addFabled = mutate(trpc.game.addFabled);
  const removeFabled = mutate(trpc.game.removeFabled);
  const setScript = mutate(trpc.game.setScript);
  const assignRoles = mutate(trpc.game.assignRoles);
  const sendCharacters = mutate(trpc.game.sendCharacters);
  const importState = mutate(trpc.game.importState);

  function setRole(player: Player, selected?: Role) {
    const role = selected?.id ?? null;
    return isStoryteller.value
      ? updateSeat({ seatId: player.id, set: { role } })
      : setGuess({ seatId: player.id, role });
  }

  function setBluff(index: number, selected?: Role) {
    return (isStoryteller.value ? setStorytellerBluff : setSlot)({
      index,
      role: selected?.id ?? null,
    });
  }

  function addReminder(
    player: Player,
    reminder: { role: string; name: string },
  ) {
    return (isStoryteller.value ? addSeatReminder : addNoteReminder)({
      seatId: player.id,
      ...reminder,
    });
  }

  function removeReminder({ id }: Reminder) {
    return (isStoryteller.value ? removeSeatReminder : removeNoteReminder)({
      id,
    });
  }

  function clearRoles() {
    return (isStoryteller.value ? clearSeatRoles : clearNotes)({});
  }

  if (location.hash.length > 1) watchGame(clean(location.hash.slice(1)));

  return {
    code,
    view,
    isReconnecting,
    isStoryteller,
    edition,
    roles,
    rolesByTeam,
    fabledRoles,
    otherTravelers,
    jinxed,
    players,
    bluffs,
    fabled,
    nonTravelers,
    nightOrder,
    role,
    localize,
    reminderName,
    host,
    join,
    leave,
    addSeat,
    removeSeat,
    updateSeat,
    moveSeat,
    swapSeats,
    randomize,
    removeAll,
    claim,
    vacate,
    setPronouns,
    update,
    addFabled,
    removeFabled,
    setScript,
    assignRoles,
    sendCharacters,
    importState,
    setRole,
    setBluff,
    addReminder,
    removeReminder,
    clearRoles,
  };
});
