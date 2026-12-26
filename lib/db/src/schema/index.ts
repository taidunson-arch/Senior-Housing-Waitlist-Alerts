import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const opportunitiesTable = pgTable("opportunities", {
  id: text("id").primaryKey(),
  sourceId: text("source_id").notNull(),
  data: jsonb("data").$type<Record<string, unknown>>().notNull(),
  firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  stageChangedAt: timestamp("stage_changed_at", { withTimezone: true }),
  missedChecks: integer("missed_checks").notNull().default(0),
});

export const sourceStatusTable = pgTable("source_status", {
  id: text("id").primaryKey(),
  status: text("status").notNull(),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }).notNull(),
  claimedAt: timestamp("claimed_at", { withTimezone: true }),
  version: integer("version").notNull().default(0),
});
