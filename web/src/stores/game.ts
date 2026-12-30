import { TRPCClientError } from "@trpc/client";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { Unsubscribable } from "@trpc/server/observable";
import { defineStore } from "pinia";
import { computed, ref, shallowRef } from "vue";
import editionsJson from "../../../data/editions.json";
import fabledJson from "../../../data/fabled.json";
import jinxesJson from "../../../data/hatred.json";
import rolesJson from "../../../data/roles.json";
import type { Script } from "../../../server/src/data.ts";
import type { AppRouter } from "../../../server/src/router.ts";
import { icons } from "../assets.ts";
import { i18n } from "../i18n/index.ts";
import { trpc } from "../trpc.ts";
import { useUiStore } from "./ui.ts";

export type Inputs = inferRouterInputs<AppRouter>;
type NoteInput = Inputs["seat"]["setNotes"]["notes"][number];
export type View =
  inferRouterOutputs<AppRouter>["game"]["watch"] extends AsyncIterable<infer T>
    ? T
    : never;
type Bluffs = Extract<View, { audience: "storyteller" }>["bluffs"];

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

export type Reminder = { id: number; role: string; name: string };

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

const clean = (id: string) => id.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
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
  action: () => Promise<void>,
) {
  try {
    await action();
  } catch (error) {
    if (!(error instanceof SyntaxError || error instanceof TRPCClientError)) {
      throw error;
    }
    alert(prefix + error.message);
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
          alert(error.message);
          leave();
        },
      },
    );
  }

  async function host() {
    watchGame((await trpc.game.create.mutate()).code);
  }

  function join(gameCode: string) {
    useUiStore().isPublic = false;
    watchGame(clean(gameCode));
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
  const setNotes = mutate(trpc.seat.setNotes);
  const addSeatReminder = mutate(trpc.reminder.add);
  const removeSeatReminder = mutate(trpc.reminder.remove);
  const update = mutate(trpc.game.update);
  const setScript = mutate(trpc.game.setScript);
  const assignRoles = mutate(trpc.game.assignRoles);
  const sendCharacters = mutate(trpc.game.sendCharacters);
  const importState = mutate(trpc.game.importState);

  function replaceNote(match: (note: NoteInput) => boolean, note?: NoteInput) {
    return setNotes({
      notes: [
        ...notes.value.filter((existing) => !match(existing)),
        ...(note ? [note] : []),
      ],
    });
  }

  function setRole(player: Player, selected?: Role) {
    return isStoryteller.value
      ? updateSeat({ seatId: player.id, set: { role: selected?.id ?? null } })
      : replaceNote(
          (note) => note.targetSeatId === player.id && note.name === null,
          selected && {
            targetSeatId: player.id,
            slot: null,
            role: selected.id,
            name: null,
          },
        );
  }

  function setBluff(index: number, selected?: Role) {
    const current = view.value;
    if (current?.audience !== "storyteller") {
      return replaceNote(
        (note) => note.slot === index,
        selected && {
          targetSeatId: null,
          slot: index,
          role: selected.id,
          name: null,
        },
      );
    }
    const next: Bluffs = [...current.bluffs];
    next[index] = selected?.id ?? null;
    return update({ set: { bluffs: next } });
  }

  function addReminder(
    player: Player,
    reminder: { role: string; name: string },
  ) {
    return isStoryteller.value
      ? addSeatReminder({ seatId: player.id, ...reminder })
      : setNotes({
          notes: [
            ...notes.value,
            { targetSeatId: player.id, slot: null, ...reminder },
          ],
        });
  }

  function removeReminder({ id }: Reminder) {
    return isStoryteller.value
      ? removeSeatReminder({ id })
      : setNotes({ notes: notes.value.filter((note) => note.id !== id) });
  }

  function clearRoles() {
    return isStoryteller.value ? clearSeatRoles({}) : setNotes({ notes: [] });
  }

  if (location.hash.length > 1) join(location.hash.slice(1));

  return {
    code,
    view,
    isReconnecting,
    isStoryteller,
    edition,
    roles,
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
