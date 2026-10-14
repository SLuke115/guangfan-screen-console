import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// These tables are migration-owned. API handlers never create or alter them.
export const accounts = sqliteTable("accounts", {
  owner: text("owner").primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  csrf: text("csrf").notNull(),
  created: real("created").notNull(),
});

export const pairCodes = sqliteTable("pair_codes", {
  code: text("code").primaryKey(), // SHA-256 of a single-use random code.
  owner: text("owner").notNull(),
  expires: real("expires").notNull(),
}, (table) => [uniqueIndex("pair_owner").on(table.owner), index("pair_expiry").on(table.expires)]);

export const devices = sqliteTable("devices", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  name: text("name").notNull(),
  token: text("token").notNull(), // Only the token digest is persisted.
  tokenExpires: real("token_expires").notNull(),
  seen: real("seen").notNull().default(0),
  status: text("status").notNull().default("{}"),
}, (table) => [uniqueIndex("device_token").on(table.token), index("device_owner").on(table.owner)]);

export const media = sqliteTable("media", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  title: text("title").notNull(),
  original: text("original").notNull(),
  kind: text("kind").notNull(),
  detail: text("detail").notNull().default(""),
  state: text("state").notNull(),
  progress: integer("progress").notNull().default(0),
  error: text("error").notNull().default(""),
  bytes: integer("bytes").notNull().default(0),
  duration: real("duration").notNull().default(0),
  width: integer("width").notNull().default(800),
  height: integer("height").notNull().default(1280),
  sha256: text("sha256").notNull().default(""),
  protected: integer("protected").notNull().default(0),
  legacyRemote: text("legacy_remote").notNull().default(""),
  created: real("created").notNull(),
  deletedAt: real("deleted_at").notNull().default(0),
  previousState: text("previous_state").notNull().default("ready"),
  originalKey: text("original_key").notNull().default(""),
  preparedKey: text("prepared_key").notNull().default(""),
  thumbKey: text("thumb_key").notNull().default(""),
  prepareDevice: text("prepare_device").notNull().default(""),
  prepareLease: text("prepare_lease").notNull().default(""),
  prepareUntil: real("prepare_until").notNull().default(0),
  prepareAttempts: integer("prepare_attempts").notNull().default(0),
}, (table) => [index("media_owner_created").on(table.owner, table.created), index("media_prepare_queue").on(table.owner, table.state, table.prepareUntil)]);

export const prepareArtifacts = sqliteTable("prepare_artifacts", {
  id: text("id").primaryKey(),
  media: text("media").notNull(),
  owner: text("owner").notNull(),
  lease: text("lease").notNull(),
  kind: text("kind").notNull(),
  objectKey: text("object_key").notNull(),
  sha256: text("sha256").notNull(),
  bytes: integer("bytes").notNull(),
  created: real("created").notNull(),
}, (table) => [uniqueIndex("prepare_artifact_kind").on(table.media, table.lease, table.kind), index("prepare_artifact_owner").on(table.owner, table.created)]);

export const jobs = sqliteTable("jobs", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  device: text("device").notNull(),
  action: text("action").notNull(),
  media: text("media").notNull().default(""),
  state: text("state").notNull(),
  payload: text("payload").notNull().default("{}"),
  result: text("result").notNull().default("{}"),
  lease: real("lease").notNull().default(0),
  attempts: integer("attempts").notNull().default(0),
  ackNonce: text("ack_nonce").notNull().default(""),
  created: real("created").notNull(),
}, (table) => [
  index("job_owner_created").on(table.owner, table.created),
  index("job_device_queue").on(table.device, table.state, table.created),
  // Concurrent browser requests cannot queue two operations for one device.
  uniqueIndex("job_one_active_per_device").on(table.device).where(sql`${table.state} IN ('queued','running')`),
]);

export const rateLimits = sqliteTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expires: real("expires").notNull(),
}, (table) => [index("rate_limit_expiry").on(table.expires)]);
