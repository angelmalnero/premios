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
import type { CardSpec } from "../cards";
import type { CharacterLook, CharacterVoice } from "../characters";
import type { DesignDoc } from "../design";
import type { QuizSpec } from "../types";
import type { CreditsConfig } from "../credits";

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
  canManage: boolean("can_manage").notNull().default(false),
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
  galaStartsAt: timestamp("gala_starts_at", { withTimezone: true }),
  lobbySongId: uuid("lobby_song_id"),
  creditsSongId: uuid("credits_song_id"),
  /** Cuándo se movió la gala por última vez (para el reloj del quiz). */
  galaMovedAt: timestamp("gala_moved_at", { withTimezone: true }),
  /** Créditos finales editados a mano (null: los automáticos tal cual). */
  credits: jsonb("credits").$type<Partial<CreditsConfig>>(),
  /** Volumen de la música (0-100), de los efectos y fundido entre canciones (ms). */
  musicVolume: integer("music_volume").notNull().default(85),
  sfxVolume: integer("sfx_volume").notNull().default(80),
  musicFade: integer("music_fade").notNull().default(1200),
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
  /** Grupo en la votación: principal (arriba), otro (por defecto) o menor. */
  tier: text("tier", { enum: ["main", "other", "minor"] }).notNull().default("other"),
  notes: text("notes").notNull().default(""),
  liveVote: boolean("live_vote").notNull().default(false),
  backgroundPhotoId: uuid("background_photo_id"),
  galaPosition: integer("gala_position"),
  songId: uuid("song_id"),
  createdAt: createdAt(),
});

export const nominees = pgTable("nominees", {
  id: uuid("id").primaryKey().defaultRandom(),
  categoryId: uuid("category_id").notNull(),
  name: text("name").notNull(),
  achievement: text("achievement").notNull().default(""),
  imageId: uuid("image_id"),
  photoId: uuid("photo_id"),
  /** Si el nominado es alguien del grupo (para el salón de la fama). */
  userId: uuid("user_id"),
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
  kind: text("kind", { enum: ["text", "photos", "award", "year", "design", "trailer", "quiz", "capsule"] }).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  folderId: uuid("folder_id"),
  imageId: uuid("image_id"),
  winnerName: text("winner_name").notNull().default(""),
  winnerUserId: uuid("winner_user_id"),
  songId: uuid("song_id"),
  /** Diapositiva libre: el diseño del lienzo. */
  design: jsonb("design").$type<DesignDoc>(),
  /** Pregunta del quiz: respuestas, cuál es la buena y segundos para contestar. */
  quiz: jsonb("quiz").$type<QuizSpec>(),
  /** Fotos que usa el diseño (para no borrarlas). */
  imageIds: uuid("image_ids").array().notNull().default([]),
  photoIds: uuid("photo_ids").array().notNull().default([]),
  mediaIds: uuid("media_ids").array().notNull().default([]),
  galaPosition: integer("gala_position").notNull().default(0),
  createdAt: createdAt(),
});

/** Portada, entrada de cada premio y despedida diseñadas a mano (si no, automáticas). */
export const galaDesigns = pgTable("gala_designs", {
  key: text("key", { enum: ["intro", "category", "outro"] }).primaryKey(),
  design: jsonb("design").$type<DesignDoc>().notNull(),
  imageIds: uuid("image_ids").array().notNull().default([]),
  photoIds: uuid("photo_ids").array().notNull().default([]),
  mediaIds: uuid("media_ids").array().notNull().default([]),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const galaReactions = pgTable("gala_reactions", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid("user_id").notNull(),
  emoji: text("emoji").notNull(),
  createdAt: createdAt(),
});

/** Recuento de reacciones por diapositiva, para el recuerdo (las sueltas se borran al día). */
/** Apuestas en directo: quién cree cada uno que gana, justo antes del sobre. */
export const galaBets = pgTable(
  "gala_bets",
  {
    categoryId: uuid("category_id").notNull(),
    userId: uuid("user_id").notNull(),
    nomineeId: uuid("nominee_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.categoryId, t.userId] })],
);

/** Respuestas al quiz: una por persona y pregunta, con sus puntos. */
export const quizAnswers = pgTable(
  "quiz_answers",
  {
    slideId: uuid("slide_id").notNull(),
    userId: uuid("user_id").notNull(),
    answer: integer("answer").notNull(),
    points: integer("points").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.slideId, t.userId] })],
);

/** Muro de mensajes de la gala: salen flotando en la pantalla grande. */
export const galaMessages = pgTable("gala_messages", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  userId: uuid("user_id").notNull(),
  text: text("text").notNull(),
  createdAt: createdAt(),
});

/** Cápsula del tiempo: sealed se escribió este año; ready se abre en esta gala. */
export const capsuleNotes = pgTable("capsule_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull(),
  text: text("text").notNull(),
  state: text("state", { enum: ["sealed", "ready"] }).notNull().default("sealed"),
  createdAt: createdAt(),
});

export const galaMoments = pgTable(
  "gala_moments",
  {
    galaKey: text("gala_key").notNull(),
    emoji: text("emoji").notNull(),
    n: integer("n").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.galaKey, t.emoji] })],
);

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

export const loginAttempts = pgTable("login_attempts", {
  key: text("key").primaryKey(),
  failures: integer("failures").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
});

export const galaPresence = pgTable("gala_presence", {
  userId: uuid("user_id").primaryKey(),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  /** Selfie de la alfombra roja (va también al álbum). */
  selfieId: uuid("selfie_id"),
  selfieAt: timestamp("selfie_at", { withTimezone: true }),
});

export const songs = pgTable("songs", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  mime: text("mime").notNull(),
  bytes: integer("bytes").notNull(),
  partCount: integer("part_count").notNull(),
  /** song: música de la gala. clip: vídeo o GIF de una diapositiva libre. */
  kind: text("kind", { enum: ["song", "clip"] }).notNull().default("song"),
  ready: boolean("ready").notNull().default(false),
  /** Volumen propio de la canción (0-100) y segundo en que empieza. */
  volume: integer("volume").notNull().default(100),
  startAt: integer("start_at").notNull().default(0),
  createdAt: createdAt(),
});

export const songParts = pgTable(
  "song_parts",
  {
    songId: uuid("song_id").notNull(),
    idx: integer("idx").notNull(),
    blobPath: text("blob_path"),
    data: bytea("data"),
    bytes: integer("bytes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.songId, t.idx] })],
);

export const photoReactions = pgTable(
  "photo_reactions",
  {
    photoId: uuid("photo_id").notNull(),
    userId: uuid("user_id").notNull(),
    emoji: text("emoji").notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.userId] })],
);

export const photoPeople = pgTable(
  "photo_people",
  {
    photoId: uuid("photo_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.userId] })],
);

/** Personajes que presentan la gala: aspecto y voz. */
export const galaCharacters = pgTable("gala_characters", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  look: jsonb("look").$type<CharacterLook>().notNull(),
  voice: jsonb("voice").$type<CharacterVoice>().notNull(),
  createdAt: createdAt(),
});

/** Lo que dice cada personaje en cada diapositiva (gala_key, como en el directo). */
export const galaLines = pgTable("gala_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  characterId: uuid("character_id").notNull(),
  galaKey: text("gala_key").notNull(),
  moment: integer("moment").$type<0 | 1>().notNull().default(0),
  position: integer("position").notNull().default(0),
  text: text("text").notNull(),
  size: text("size", { enum: ["corner", "big"] }).notNull().default("corner"),
});

/** Voces de personas (con su permiso), creadas en ElevenLabs. */
export const voiceClones = pgTable("voice_clones", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  providerId: text("provider_id").notNull(),
  createdAt: createdAt(),
});

/** Frases ya dichas con esas voces: no se pagan dos veces. */
export const voiceClips = pgTable("voice_clips", {
  key: text("key").primaryKey(),
  cloneId: uuid("clone_id").notNull(),
  data: bytea("data").notNull(),
  createdAt: createdAt(),
});

/** El personaje de cada premio (gala_key "cat:id" o "slide:id"). */
export const galaMascots = pgTable("gala_mascots", {
  galaKey: text("gala_key").primaryKey(),
  characterId: uuid("character_id").notNull(),
});

/** Cartas coleccionables. La foto es del álbum (photo_id) o de un premio (image_id). */
export const cards = pgTable("cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id"),
  spec: jsonb("spec").$type<CardSpec>().notNull(),
  photoId: uuid("photo_id"),
  imageId: uuid("image_id"),
  /** De un ganador que aún no se ha destapado: solo la ve el admin. */
  held: boolean("held").notNull().default(false),
  createdAt: createdAt(),
});
