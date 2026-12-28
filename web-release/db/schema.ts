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

// Application accounts are independent of hosted Site access.
// A matched, trusted native identity can reuse its existing profile ID.
export const appAccounts = sqliteTable("app_accounts", {
  userId: text("user_id").primaryKey(),
  email: text("email").notNull().unique(),
  salt: text("salt").notNull(),
  passwordHash: text("password_hash").notNull(),
  kdf: text("kdf").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const authSessions = sqliteTable("auth_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  userId: text("user_id").notNull().references(()=>appAccounts.userId,{onDelete:"cascade"}),
  expiresAt: integer("expires_at").notNull(),
});

export const authAttempts = sqliteTable("auth_attempts", {
  scope: text("scope").notNull(),
  period: integer("period").notNull(),
  count: integer("count").notNull(),
}, t=>[primaryKey({columns:[t.scope,t.period]})]);

export const userSettings=sqliteTable("user_settings",{
 userId:text("user_id").primaryKey(),
 displayName:text("display_name").notNull().default(""),
 reader:text("reader").notNull().default("{}"),
 avatar:integer("avatar").notNull().default(0),
 updatedAt:integer("updated_at").notNull(),
});
export const devotionalHistory=sqliteTable("devotional_history",{
 userId:text("user_id").notNull(),
 entryId:text("entry_id").notNull(),
 dayKey:text("day_key").notNull(),
 devotional:text("devotional").notNull(),
 createdAt:integer("created_at").notNull(),
},t=>[primaryKey({columns:[t.userId,t.entryId]})]);
export const readerMarks=sqliteTable("reader_marks",{
 userId:text("user_id").notNull(),
 entryId:text("entry_id").notNull(),
 markId:text("mark_id").notNull(),
 data:text("data").notNull(),
 createdAt:integer("created_at").notNull(),
},t=>[primaryKey({columns:[t.userId,t.entryId,t.markId]})]);
export const sharedDevotionals=sqliteTable("shared_devotionals",{
 token:text("token").primaryKey(),
 ownerId:text("owner_id").notNull(),
 entryId:text("entry_id").notNull(),
 devotional:text("devotional").notNull(),
 createdAt:integer("created_at").notNull(),
});
export const studyGroups=sqliteTable("study_groups",{
 id:text("id").primaryKey(),
 ownerId:text("owner_id").notNull(),
 name:text("name").notNull(),
 invite:text("invite").notNull().unique(),
 createdAt:integer("created_at").notNull(),
});
export const groupMembers=sqliteTable("group_members",{
 groupId:text("group_id").notNull().references(()=>studyGroups.id,{onDelete:"cascade"}),
 userId:text("user_id").notNull(),
 joinedAt:integer("joined_at").notNull(),
},t=>[primaryKey({columns:[t.groupId,t.userId]})]);
export const groupReadings=sqliteTable("group_readings",{
 id:text("id").primaryKey(),
 groupId:text("group_id").notNull().references(()=>studyGroups.id,{onDelete:"cascade"}),
 authorId:text("author_id").notNull(),
 devotional:text("devotional").notNull(),
 createdAt:integer("created_at").notNull(),
});
export const groupReadProgress=sqliteTable("group_read_progress",{
 readingId:text("reading_id").notNull().references(()=>groupReadings.id,{onDelete:"cascade"}),
 userId:text("user_id").notNull(),
 completedAt:integer("completed_at").notNull(),
},t=>[primaryKey({columns:[t.readingId,t.userId]})]);

// Short-lived, encrypted local inference queue. Only the server and the
// authenticated owner-controlled runner can read prompts. Browser access is
// scoped to the requesting account.
export const localAiJobs=sqliteTable("local_ai_jobs",{
 id:text("id").primaryKey(),owner:text("owner").notNull(),stage:text("stage").notNull(),
 status:text("status").notNull(),payload:text("payload").notNull(),state:text("state").notNull(),
 result:text("result"),lease:text("lease"),leaseUntil:integer("lease_until").notNull().default(0),
 createdAt:integer("created_at").notNull(),expiresAt:integer("expires_at").notNull(),
});
export const localAiHeartbeat=sqliteTable("local_ai_heartbeat",{
 id:text("id").primaryKey(),lastSeen:integer("last_seen").notNull(),features:text("features").notNull()
});
// Aggregate counts only: no content, user identifiers, per-request IDs or prompts.
export const aiDailyMetrics=sqliteTable("ai_daily_metrics",{
 day:text("day").notNull(),provider:text("provider").notNull(),outcome:text("outcome").notNull(),
 retrieval:text("retrieval").notNull(),count:integer("count").notNull().default(0),
 durationMs:integer("duration_ms").notNull().default(0),
},t=>[primaryKey({columns:[t.day,t.provider,t.outcome,t.retrieval]})]);
export const aiTraceBudget=sqliteTable("ai_trace_budget",{
 month:text("month").primaryKey(),count:integer("count").notNull().default(0),
});

// Atomic, account-wide daily budget for Cloudflare Workers AI.
export const aiCloudflareBudget=sqliteTable("ai_cloudflare_budget",{
 day:text("day").primaryKey(),neurons:integer("neurons").notNull().default(0),
});

// Bounded synthetic CI evaluations: no personal data, one claim per case/day.
export const aiEvalRuns=sqliteTable("ai_eval_runs",{
 day:text("day").notNull(),fixture:text("fixture").notNull(),result:text("result"),
},t=>[primaryKey({columns:[t.day,t.fixture]})]);
