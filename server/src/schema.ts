import {
  type AnyPgColumn,
  boolean,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type { Bluffs, Script } from "./data.ts";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

const seatRef = (name: string) =>
  integer(name).references(() => seats.id, { onDelete: "cascade" });

export const games = pgTable("games", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  code: text().notNull().unique(),
  storytellerId: text("storyteller_id").notNull(),
  edition: text().notNull().default("tb"),
  script: jsonb().$type<Script>(),
  fabled: jsonb().$type<string[]>().notNull().default([]),
  bluffs: jsonb().$type<Bluffs>().notNull().default([null, null, null]),
  phase: text({ enum: ["setup", "night", "day", "ended"] })
    .notNull()
    .default("setup"),
  day: integer().notNull().default(0),
  winner: text({ enum: ["good", "evil"] }),
  revealed: boolean().notNull().default(false),
  voteHistoryVisible: boolean("vote_history_visible").notNull().default(true),
  voteSpeedMs: integer("vote_speed_ms").notNull().default(3000),
  markedSeatId: integer("marked_seat_id").references(
    (): AnyPgColumn => seats.id,
    { onDelete: "set null" },
  ),
  createdAt: createdAt(),
});

export const seats = pgTable(
  "seats",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    gameId: integer("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    name: text().notNull(),
    pronouns: text().notNull().default(""),
    playerId: text("player_id"),
    role: text(),
    shownRole: text("shown_role"),
    deliveredRole: text("delivered_role"),
    dead: boolean().notNull().default(false),
    ghostVoteUsed: boolean("ghost_vote_used").notNull().default(false),
  },
  (seat) => [unique().on(seat.gameId, seat.playerId)],
);

export const reminders = pgTable("reminders", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  seatId: seatRef("seat_id").notNull(),
  role: text().notNull(),
  name: text().notNull(),
});

export const notes = pgTable("notes", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  ownerSeatId: seatRef("owner_seat_id").notNull(),
  targetSeatId: seatRef("target_seat_id"),
  slot: integer(),
  role: text().notNull(),
  name: text(),
});

export const nominations = pgTable("nominations", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  gameId: integer("game_id")
    .notNull()
    .references(() => games.id, { onDelete: "cascade" }),
  day: integer().notNull(),
  nominatorSeatId: seatRef("nominator_seat_id").notNull(),
  nomineeSeatId: seatRef("nominee_seat_id").notNull(),
  kind: text({ enum: ["execution", "exile"] }).notNull(),
  status: text({ enum: ["pending", "voting", "closed", "rejected"] }).notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  pausedAt: timestamp("paused_at", { withTimezone: true }),
  majority: integer(),
  createdAt: createdAt(),
});

export const votes = pgTable(
  "votes",
  {
    nominationId: integer("nomination_id")
      .notNull()
      .references(() => nominations.id, { onDelete: "cascade" }),
    seatId: seatRef("seat_id").notNull(),
    handUp: boolean("hand_up").notNull(),
  },
  (vote) => [primaryKey({ columns: [vote.nominationId, vote.seatId] })],
);

export const prompts = pgTable("prompts", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  seatId: seatRef("seat_id").notNull(),
  createdAt: createdAt(),
  kind: text({ enum: ["players", "characters"] }).notNull(),
  count: integer().notNull(),
  seatIds: integer("seat_ids").array(),
  roles: text().array(),
  seen: boolean().notNull().default(false),
});

export const infoCards = pgTable("info_cards", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  seatId: seatRef("seat_id").notNull(),
  createdAt: createdAt(),
  text: text(),
  seatIds: integer("seat_ids").array().notNull().default([]),
  roles: text().array().notNull().default([]),
  number: integer(),
  yes: boolean(),
  seen: boolean().notNull().default(false),
});
