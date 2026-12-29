import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const games = pgTable("games", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  code: text().notNull().unique(),
  storytellerId: text("storyteller_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
