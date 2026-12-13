import {
  bigint,
  boolean,
  customType,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType() {
    return "bytea";
  },
});

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const images = pgTable("images", {
  id: uuid("id").primaryKey().defaultRandom(),
  mime: text("mime").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  displayName: text("display_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: text("role", { enum: ["admin", "user"] }).notNull().default("user"),
  createdAt: createdAt(),
});

export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  eventName: text("event_name").notNull(),
  opensAt: timestamp("opens_at", { withTimezone: true }),
  closesAt: timestamp("closes_at", { withTimezone: true }),
  presentationUnlocked: boolean("presentation_unlocked").notNull(),
  inviteCode: text("invite_code").notNull(),
  galaLive: boolean("gala_live").notNull().default(false),
  galaKey: text("gala_key").notNull().default("intro"),
  galaStep: integer("gala_step").notNull().default(0),
  galaVersion: integer("gala_version").notNull().default(0),
  proposalsOpen: boolean("proposals_open").notNull().default(false),
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  thumbnailId: uuid("thumbnail_id"),
  position: integer("position").notNull().default(0),
  presenter: text("presenter").notNull().default(""),
  revealStyle: text("reveal_style", { enum: ["eliminate", "direct", "podium"] })
    .notNull()
    .default("eliminate"),
  hideVotes: boolean("hide_votes").notNull().default(false),
  notes: text("notes").notNull().default(""),
  liveVote: boolean("live_vote").notNull().default(false),
  backgroundPhotoId: uuid("background_photo_id"),
  galaPosition: integer("gala_position"),
  createdAt: createdAt(),
});

export const nominees = pgTable("nominees", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id").notNull(),
  name: text("name").notNull(),
  achievement: text("achievement").notNull().default(""),
  imageId: uuid("image_id"),
  photoId: uuid("photo_id"),
  position: integer("position").notNull().default(0),
});

export const votes = pgTable(
  "votes",
  {
    userId: uuid("user_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    nomineeId: uuid("nominee_id").notNull(),
    reason: text("reason"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.categoryId] })],
);

export const predictions = pgTable(
  "predictions",
  {
    userId: uuid("user_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    nomineeId: uuid("nominee_id").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.categoryId] })],
);

export const proposals = pgTable("proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  kind: text("kind", { enum: ["nominee", "category"] }).notNull(),
  categoryId: uuid("category_id"),
  title: text("title").notNull(),
  reason: text("reason").notNull().default(""),
  status: text("status", { enum: ["pending", "accepted", "rejected"] })
    .notNull()
    .default("pending"),
  createdAt: createdAt(),
});

export const galaSlides = pgTable("gala_slides", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind", { enum: ["text", "photos", "award"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  folderId: uuid("folder_id"),
  imageId: uuid("image_id"),
  winnerName: text("winner_name").notNull().default(""),
  galaPosition: integer("gala_position").notNull().default(0),
  createdAt: createdAt(),
});

export const galaReactions = pgTable("gala_reactions", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid("user_id").notNull(),
  emoji: text("emoji").notNull(),
  createdAt: createdAt(),
});

export const editions = pgTable("editions", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  data: jsonb("data").notNull(),
  imageIds: uuid("image_ids").array().notNull().default([]),
  closedAt: timestamp("closed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const photos = pgTable("photos", {
  id: uuid("id").primaryKey().defaultRandom(),
  blobPath: text("blob_path"),
  imageId: uuid("image_id"),
  thumbId: uuid("thumb_id").notNull(),
  userId: uuid("user_id"),
  width: integer("width").notNull(),
  height: integer("height").notNull(),
  bytes: integer("bytes").notNull().default(0),
  folderId: uuid("folder_id"),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const albumFolders = pgTable("album_folders", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdBy: uuid("created_by"),
  createdAt: createdAt(),
});
