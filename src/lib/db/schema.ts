import {
  pgEnum,
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  uniqueIndex,
  index,
  check,
  unique,
  foreignKey,
  jsonb
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import type { PhotostripSettings } from "@/lib/photostrip/settings";

export const sessionStatus = pgEnum("session_status", [
  "CREATED",
  "CREATOR_COMPLETED",
  "WAITING_FOR_PARTNER",
  "PARTNER_IN_PROGRESS",
  "PARTNER_COMPLETED",
  "COMPLETED",
  "EXPIRED",
  "CANCELLED"
]);
export const participantRole = pgEnum("participant_role", ["creator", "partner"]);

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  creatorName: text("creator_name").notNull(),
  partnerName: text("partner_name"),
  status: sessionStatus("status").notNull().default("CREATED"),
  inviteTokenHash: text("invite_token_hash").notNull(),
  ownerTokenHash: text("owner_token_hash").notNull(),
  message: text("message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  inviteConsumedAt: timestamp("invite_consumed_at", { withTimezone: true }),
  inviteRevokedAt: timestamp("invite_revoked_at", { withTimezone: true })
}, (table) => [
  uniqueIndex("sessions_invite_hash_idx").on(table.inviteTokenHash),
  uniqueIndex("sessions_owner_hash_idx").on(table.ownerTokenHash),
  index("sessions_expiry_idx").on(table.expiresAt),
  index("sessions_status_idx").on(table.status),
  check("session_names_nonempty", sql`length(trim(${table.creatorName})) > 0`)
]);

export const participants = pgTable("participants", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  role: participantRole("role").notNull(),
  nickname: text("nickname").notNull(),
  accessTokenHash: text("access_token_hash"),
  completedAt: timestamp("completed_at", { withTimezone: true })
}, (table) => [
  uniqueIndex("participant_session_role_idx").on(table.sessionId, table.role),
  unique("participant_id_session_idx").on(table.id, table.sessionId),
  check("participant_nickname_nonempty", sql`length(trim(${table.nickname})) > 0`)
]);

export const photos = pgTable("photos", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  participantId: uuid("participant_id").notNull().references(() => participants.id, { onDelete: "cascade" }),
  poseNumber: integer("pose_number").notNull(),
  storageKey: text("storage_key").notNull(),
  mimeType: text("mime_type").notNull(),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  uniqueIndex("photos_participant_pose_idx").on(table.participantId, table.poseNumber),
  index("photos_session_idx").on(table.sessionId),
  foreignKey({
    columns: [table.participantId, table.sessionId],
    foreignColumns: [participants.id, participants.sessionId],
    name: "photo_participant_session_fk"
  }).onDelete("cascade"),
  check("photo_pose_range", sql`${table.poseNumber} between 1 and 4`),
  check("photo_dimensions_positive", sql`${table.width} > 0 and ${table.height} > 0`),
  check("photo_mime_allowed", sql`${table.mimeType} in ('image/jpeg', 'image/png', 'image/webp')`)
]);

export const photostrips = pgTable("photostrips", {
  id: uuid("id").defaultRandom().primaryKey(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  storageKey: text("storage_key").notNull(),
  format: text("format").notNull(),
  settings: jsonb("settings").$type<PhotostripSettings>().notNull().default(sql`'{"preset":"classic","colorMode":"monochrome","layout":"portrait","poseOrder":[1,2,3,4],"swapPositions":false}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  uniqueIndex("photostrips_session_idx").on(table.sessionId),
  check("photostrip_format_allowed", sql`${table.format} in ('image/png', 'image/jpeg')`)
]);

export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  windowStartedAt: timestamp("window_started_at", { withTimezone: true }).notNull()
}, (table) => [check("rate_limit_count_nonnegative", sql`${table.count} >= 0`)]);

export const sessionsRelations = relations(sessions, ({ many }) => ({
  participants: many(participants),
  photos: many(photos),
  photostrip: many(photostrips)
}));
export const participantsRelations = relations(participants, ({ one, many }) => ({
  session: one(sessions, { fields: [participants.sessionId], references: [sessions.id] }),
  photos: many(photos)
}));
export const photosRelations = relations(photos, ({ one }) => ({
  session: one(sessions, { fields: [photos.sessionId], references: [sessions.id] }),
  participant: one(participants, { fields: [photos.participantId], references: [participants.id] })
}));
export const photostripsRelations = relations(photostrips, ({ one }) => ({
  session: one(sessions, { fields: [photostrips.sessionId], references: [sessions.id] })
}));
