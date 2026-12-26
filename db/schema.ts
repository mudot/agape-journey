import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";

export const profiles = sqliteTable("profiles", {
  userId: text("user_id").primaryKey(),
  createdAt: integer("created_at").notNull(),
});

export const library = sqliteTable("library", {
  userId: text("user_id").notNull(),
  entryId: text("entry_id").notNull(),
  devotional: text("devotional"),
  isSaved: integer("is_saved").notNull().default(0),
  note: text("note").notNull().default(""),
  updatedAt: integer("updated_at").notNull(),
}, t => [primaryKey({columns:[t.userId,t.entryId]})]);

export const journeys = sqliteTable("journeys", {
  userId: text("user_id").primaryKey(),
  planId: text("plan_id").notNull(),
  topic: text("topic").notNull(),
  startDate: text("start_date").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const journeyDays = sqliteTable("journey_days", {
  userId: text("user_id").notNull(),
  planId: text("plan_id").notNull(),
  day: integer("day").notNull(),
  devotional: text("devotional").notNull(),
  completed: integer("completed").notNull().default(0),
  updatedAt: integer("updated_at").notNull(),
}, t => [primaryKey({columns:[t.userId,t.planId,t.day]})]);

export const aiUsage = sqliteTable("ai_usage", {
  userId: text("user_id").notNull(),
  day: text("day").notNull(),
  count: integer("count").notNull().default(0),
}, t => [primaryKey({columns:[t.userId,t.day]})]);
