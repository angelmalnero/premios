import "server-only";
import { type CharacterLook, lookImages, mascotOf, type ShowCast } from "./characters";
import { byTier } from "./tiers";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { cache } from "react";
import type { SessionUser } from "./auth";
import { getDb, schema } from "./db";
import type { DesignFields } from "./design";
import { creditsOf } from "./credits";
import {
  categoryFields,
  defaultFixedDesign,
  FIXED_TITLE,
  type FixedKey,
  introFields,
  outroFields,
} from "./design-fields";
import {
  buildSlides,
  joinNames,
  MAX_CAPSULE,
  porraRevealed,
  revealedQuizIds,
  revealedAwardIds,
  revealedCategoryIds,
  type Slide,
  slideLabel,
  winnersOf,
} from "./gala";
import {
  type AlbumFolder,
  type AlbumPerson,
  type PhotoReaction,
  type AlbumPhoto,
  type CapsuleNote,
  type CategoryCardView,
  type CreditStats,
  type GalaPoll,
  type GalaReveal,
  imageUrl,
  type NomineeView,
  type PorraEntry,
  type RevealStyle,
  type ShowCategory,
  type ShowData,
  type ShowItem,
  type GuionItem,
  type ShowDesigns,
  type ShowSlide,
  type ShowSong,
  type YearMonth,
} from "./types";

const {
  albumFolders,
  capsuleNotes,
  categories,
  editions,
  galaBets,
  galaCharacters,
  galaLines,
  galaMascots,
  galaMessages,
  galaMoments,
  galaPresence,
  galaReactions,
  galaDesigns,
  galaSlides,
  nominees,
  photoPeople,
  photoReactions,
  photos,
  predictions,
  proposals,
  quizAnswers,
  settings,
  songs,
  users,
  votes,
} = schema;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID_RE.test(value);
}

export const getSettings = cache(async () => {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(settings)
    .where(eq(settings.id, 1))
    .limit(1);
  return row;
});

/**
 * La votación normal está cerrada: pasó la fecha de cierre, o la gala ya ha
 * empezado (en directo o abierta), para que los resultados no cambien.
 */
export function isVotingClosed(s: {
  closesAt: Date | null;
  galaLive?: boolean;
  presentationUnlocked?: boolean;
}) {
  if (s.galaLive || s.presentationUnlocked) return true;
  return s.closesAt !== null && s.closesAt.getTime() <= Date.now();
}

/** La votación tiene fecha de apertura y todavía no ha llegado. */
export function isVotingNotOpen(s: { opensAt: Date | null }) {
  return s.opensAt !== null && s.opensAt.getTime() > Date.now();
}

/** Cómo está la presentación: solo el admin, en directo o abierta a todos. */
export function galaMode(s: { galaLive: boolean; presentationUnlocked: boolean }) {
  if (s.galaLive) return "live" as const;
  return s.presentationUnlocked ? ("open" as const) : ("closed" as const);
}

export async function countVoters() {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(eq(users.role, "user"));
  return row?.n ?? 0;
}

/** Dirección de la foto grande del álbum (Blob en producción, base en desarrollo). */
export function photoFullUrl(p: { id: string; blobPath: string | null; imageId: string | null }) {
  return p.blobPath || !p.imageId ? `/api/album/${p.id}` : imageUrl(p.imageId);
}

/** Nominado tal como lo ve la zona de votación (sin la foto grande). */
function toNomineeView(n: NomineeView): NomineeView {
  return {
    id: n.id,
    name: n.name,
    achievement: n.achievement,
    imageId: n.imageId,
    photoId: n.photoId,
    userId: n.userId,
  };
}

/** La gente del grupo (sin el admin), para vincular nominados y etiquetar fotos. */
export async function getMembers(): Promise<AlbumPerson[]> {
  const db = await getDb();
  return db
    .select({ id: users.id, displayName: users.displayName })
    .from(users)
    .where(eq(users.role, "user"))
    .orderBy(asc(users.displayName));
}

async function loadCategoriesWithNominees() {
  const db = await getDb();
  const [cats, noms] = await Promise.all([
    db
      .select({
        category: categories,
        background: {
          id: photos.id,
          blobPath: photos.blobPath,
          imageId: photos.imageId,
          thumbId: photos.thumbId,
        },
      })
      .from(categories)
      .leftJoin(photos, eq(photos.id, categories.backgroundPhotoId))
      .orderBy(asc(categories.position), asc(categories.createdAt)),
    db
      .select({
        id: nominees.id,
        categoryId: nominees.categoryId,
        name: nominees.name,
        achievement: nominees.achievement,
        imageId: nominees.imageId,
        photoId: nominees.photoId,
        userId: nominees.userId,
        photoThumb: photos.thumbId,
        photoBlob: photos.blobPath,
        photoImage: photos.imageId,
      })
      .from(nominees)
      .leftJoin(photos, eq(photos.id, nominees.photoId))
      .orderBy(asc(nominees.position)),
  ]);

  const byCategory = new Map<string, (NomineeView & { fullImage: string | null })[]>();
  for (const n of noms) {
    const list = byCategory.get(n.categoryId) ?? [];
    list.push({
      id: n.id,
      name: n.name,
      achievement: n.achievement,
      // Un nominado que es una foto del álbum se ve con su miniatura.
      imageId: n.imageId ?? n.photoThumb,
      photoId: n.photoId,
      userId: n.userId,
      fullImage: n.photoId
        ? photoFullUrl({ id: n.photoId, blobPath: n.photoBlob, imageId: n.photoImage })
        : n.imageId
          ? imageUrl(n.imageId)
          : null,
    });
    byCategory.set(n.categoryId, list);
  }

  return cats.map(({ category: c, background }) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    thumbnailId: c.thumbnailId,
    presenter: c.presenter,
    revealStyle: c.revealStyle as RevealStyle,
    tier: c.tier,
    hideVotes: c.hideVotes,
    notes: c.notes,
    liveVote: c.liveVote,
    background: background ? photoFullUrl(background) : null,
    backgroundThumb: background ? imageUrl(background.thumbId) : null,
    backgroundPhotoId: c.backgroundPhotoId,
    songId: c.songId,
    galaPosition: c.galaPosition ?? c.position,
    createdAt: c.createdAt,
    nominees: byCategory.get(c.id) ?? [],
  }));
}

/**
 * Categorías de la zona de votación. Las de votación en directo no salen
 * (se votan en la gala), ni las que aún no tienen nominados.
 */
export async function getVotingOverview(
  userId: string,
  { includeLive = false }: { includeLive?: boolean } = {},
): Promise<(CategoryCardView & { liveVote: boolean })[]> {
  const db = await getDb();
  const [cats, myVotes, myGuesses] = await Promise.all([
    loadCategoriesWithNominees(),
    db
      .select({ categoryId: votes.categoryId, nomineeId: votes.nomineeId, reason: votes.reason })
      .from(votes)
      .where(eq(votes.userId, userId)),
    db
      .select({ categoryId: predictions.categoryId, nomineeId: predictions.nomineeId })
      .from(predictions)
      .where(eq(predictions.userId, userId)),
  ]);
  const voteMap = new Map(myVotes.map((v) => [v.categoryId, v]));
  const guessMap = new Map(myGuesses.map((v) => [v.categoryId, v.nomineeId]));
  // Los principales primero, luego los demás y al final los menores.
  return byTier(cats)
    .filter((c) => c.nominees.length > 0 && (includeLive || !c.liveVote))
    .map((c) => ({
      id: c.id,
      title: c.title,
      tier: c.tier,
      description: c.description,
      thumbnailId: c.thumbnailId,
      liveVote: c.liveVote,
      nominees: c.nominees.map(toNomineeView),
      votedNomineeId: voteMap.get(c.id)?.nomineeId ?? null,
      votedReason: voteMap.get(c.id)?.reason ?? null,
      predictedNomineeId: guessMap.get(c.id) ?? null,
    }));
}

export async function getCategoryForVoting(
  categoryId: string,
  userId: string,
  isAdmin = false,
) {
  if (!isUuid(categoryId)) return null;
  const all = await getVotingOverview(userId, { includeLive: isAdmin });
  const index = all.findIndex((c) => c.id === categoryId);
  if (index === -1) return null;

  // Siguiente categoría sin votar (o la siguiente en orden) para encadenar.
  const after = [...all.slice(index + 1), ...all.slice(0, index)];
  const next = after.find((c) => !c.votedNomineeId && !c.liveVote) ?? null;

  return {
    category: all[index],
    position: index + 1,
    total: all.length,
    votedCount: all.filter((c) => c.votedNomineeId).length,
    prevId: all[index - 1]?.id ?? null,
    nextInOrderId: all[index + 1]?.id ?? null,
    nextId: next?.id ?? null,
  };
}

export async function getCategoryForEditing(categoryId: string) {
  if (!isUuid(categoryId)) return null;
  const all = await loadCategoriesWithNominees();
  const cat = all.find((c) => c.id === categoryId);
  if (!cat) return null;

  const db = await getDb();
  const [voteRow] = await db
    .select({ n: count() })
    .from(votes)
    .where(eq(votes.categoryId, categoryId));

  return {
    id: cat.id,
    title: cat.title,
    description: cat.description,
    thumbnailId: cat.thumbnailId,
    presenter: cat.presenter,
    revealStyle: cat.revealStyle,
    tier: cat.tier,
    hideVotes: cat.hideVotes,
    notes: cat.notes,
    liveVote: cat.liveVote,
    backgroundPhotoId: cat.backgroundPhotoId,
    backgroundThumb: cat.backgroundThumb,
    nominees: cat.nominees.map(toNomineeView),
    voteCount: voteRow?.n ?? 0,
  };
}

export async function getAdminOverview() {
  const db = await getDb();
  const [cats, votesByCategory, votesByUser, guessesByUser, people, pending] =
    await Promise.all([
      loadCategoriesWithNominees(),
      db
        .select({ categoryId: votes.categoryId, n: count() })
        .from(votes)
        .groupBy(votes.categoryId),
      db
        .select({ userId: votes.userId, n: count() })
        .from(votes)
        .innerJoin(categories, eq(categories.id, votes.categoryId))
        .where(eq(categories.liveVote, false))
        .groupBy(votes.userId),
      db
        .select({ userId: predictions.userId, n: count() })
        .from(predictions)
        .groupBy(predictions.userId),
      db
        .select({
          id: users.id,
          username: users.username,
          displayName: users.displayName,
          canManage: users.canManage,
        })
        .from(users)
        .where(eq(users.role, "user"))
        .orderBy(asc(users.createdAt)),
      db
        .select({ n: count() })
        .from(proposals)
        .where(eq(proposals.status, "pending")),
    ]);

  const catVotes = new Map(votesByCategory.map((r) => [r.categoryId, r.n]));
  const userVotes = new Map(votesByUser.map((r) => [r.userId, r.n]));
  const userGuesses = new Map(guessesByUser.map((r) => [r.userId, r.n]));

  return {
    categories: cats.map((c) => ({
      id: c.id,
      title: c.title,
      thumbnailId: c.thumbnailId,
      nomineeCount: c.nominees.length,
      voteCount: catVotes.get(c.id) ?? 0,
      liveVote: c.liveVote,
      hideVotes: c.hideVotes,
      revealStyle: c.revealStyle,
      tier: c.tier,
    })),
    /** Categorías que se votan en la zona de votación (sin las de directo). */
    votableCount: cats.filter((c) => !c.liveVote && c.nominees.length > 0).length,
    people: people.map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      canManage: p.canManage,
      votesCast: userVotes.get(p.id) ?? 0,
      guesses: userGuesses.get(p.id) ?? 0,
    })),
    pendingProposals: pending[0]?.n ?? 0,
  };
}

/* ───────────── Gala ───────────── */

type CategoryRow = Awaited<ReturnType<typeof loadCategoriesWithNominees>>[number];

async function loadGalaSlides() {
  const db = await getDb();
  return db
    .select()
    .from(galaSlides)
    .orderBy(asc(galaSlides.galaPosition), asc(galaSlides.createdAt));
}

/**
 * Orden de la gala: categorías y diapositivas propias según su posición.
 * Los premios principales se guardan para el final (el plato fuerte), en
 * el orden que tengan entre ellos.
 */
function galaOrder(
  cats: { id: string; galaPosition: number; createdAt: Date; tier?: string }[],
  slides: { id: string; galaPosition: number; createdAt: Date }[],
): ShowItem[] {
  const all = [
    ...cats.map((c) => ({ type: "category" as const, main: c.tier === "main", ...c })),
    ...slides.map((s) => ({ type: "slide" as const, main: false, ...s })),
  ].sort(
    (a, b) =>
      a.galaPosition - b.galaPosition || a.createdAt.getTime() - b.createdAt.getTime(),
  );
  return [...all.filter((x) => !x.main), ...all.filter((x) => x.main)].map(({ type, id }) => ({ type, id }));
}

async function tallyVotes(categoryIds?: string[]) {
  const db = await getDb();
  if (categoryIds && categoryIds.length === 0) return { tally: new Map<string, number>(), reasons: new Map<string, string[]>() };
  const filter = categoryIds ? inArray(votes.categoryId, categoryIds) : undefined;
  const [counts, notes] = await Promise.all([
    db
      .select({ nomineeId: votes.nomineeId, n: count() })
      .from(votes)
      .where(filter)
      .groupBy(votes.nomineeId),
    db
      .select({ nomineeId: votes.nomineeId, reason: votes.reason })
      .from(votes)
      .where(and(filter, isNotNull(votes.reason), ne(votes.reason, "")))
      .orderBy(asc(votes.updatedAt)),
  ]);
  const tally = new Map(counts.map((t) => [t.nomineeId, t.n]));
  const reasons = new Map<string, string[]>();
  for (const r of notes) {
    if (!r.reason) continue;
    const list = reasons.get(r.nomineeId) ?? [];
    list.push(r.reason);
    reasons.set(r.nomineeId, list);
  }
  return { tally, reasons };
}

/** Puntos de la porra: uno por cada ganador acertado. */
async function computePorra(cats: ShowCategory[]): Promise<{ entries: PorraEntry[]; players: number }> {
  const db = await getDb();
  const rows = await db
    .select({
      userId: predictions.userId,
      name: users.displayName,
      categoryId: predictions.categoryId,
      nomineeId: predictions.nomineeId,
    })
    .from(predictions)
    .innerJoin(users, eq(users.id, predictions.userId));

  const winners = new Map(cats.map((c) => [c.id, new Set(winnersOf(c).map((w) => w.id))]));
  const byUser = new Map<string, PorraEntry>();
  for (const r of rows) {
    if (!winners.has(r.categoryId)) continue;
    const entry = byUser.get(r.userId) ?? { name: r.name, points: 0 };
    if (winners.get(r.categoryId)?.has(r.nomineeId)) entry.points += 1;
    byUser.set(r.userId, entry);
  }
  const entries = [...byUser.values()].sort(
    (a, b) => b.points - a.points || a.name.localeCompare(b.name, "es"),
  );
  return { entries, players: entries.length };
}

function toShowCategory(
  c: CategoryRow,
  tally: Map<string, number>,
  reasons: Map<string, string[]>,
  {
    withResults,
    withNotes,
    lite = false,
  }: { withResults: boolean; withNotes: boolean; lite?: boolean },
): ShowCategory {
  const list = c.nominees.map((n) => ({
    id: n.id,
    name: n.name,
    achievement: n.achievement,
    image: lite && n.imageId ? imageUrl(n.imageId) : n.fullImage,
    votes: withResults ? (tally.get(n.id) ?? 0) : 0,
    reasons: withResults ? (reasons.get(n.id) ?? []) : [],
    userId: n.userId,
  }));
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    image: c.thumbnailId ? imageUrl(c.thumbnailId) : null,
    background: lite ? c.backgroundThumb : c.background,
    presenter: c.presenter,
    tier: c.tier,
    revealStyle: c.revealStyle,
    hideVotes: c.hideVotes,
    liveVote: c.liveVote,
    notes: withNotes ? c.notes : "",
    song: c.songId,
    nominees: list,
    totalVotes: list.reduce((sum, n) => sum + n.votes, 0),
  };
}

/** Fotos del pase de una carpeta. En los móviles, miniaturas (pesan poco). */
async function slidePhotos(folderId: string | null, lite: boolean) {
  const db = await getDb();
  const rows = await db
    .select({
      id: photos.id,
      blobPath: photos.blobPath,
      imageId: photos.imageId,
      thumbId: photos.thumbId,
      width: photos.width,
      height: photos.height,
    })
    .from(photos)
    .where(folderId ? eq(photos.folderId, folderId) : undefined)
    .orderBy(folderId ? asc(photos.takenAt) : sql`random()`)
    .limit(40);
  return {
    photos: rows.map((p) => (lite ? imageUrl(p.thumbId) : photoFullUrl(p))),
    ratios: rows.map((p) => (p.height > 0 ? Math.round((p.width / p.height) * 100) / 100 : 1.5)),
  };
}

const monthName = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", month: "long" });
const monthOf = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Madrid",
  year: "numeric",
  month: "2-digit",
});

/** Hasta `n` elementos repartidos a lo largo de la lista. */
function spread<T>(list: T[], n: number) {
  if (list.length <= n) return list;
  return Array.from({ length: n }, (_, i) => list[Math.round((i * (list.length - 1)) / (n - 1))]);
}

/**
 * El año en un minuto: los últimos 12 meses con fotos, con hasta 6 fotos
 * de cada uno repartidas por el mes.
 */
async function yearMonths(folderId: string | null): Promise<YearMonth[]> {
  const db = await getDb();
  const rows = await db
    .select({ thumbId: photos.thumbId, takenAt: photos.takenAt })
    .from(photos)
    .where(folderId ? eq(photos.folderId, folderId) : undefined)
    .orderBy(asc(photos.takenAt));

  const groups: { key: string; date: Date; list: typeof rows }[] = [];
  for (const p of rows) {
    const key = monthOf.format(p.takenAt);
    const last = groups.at(-1);
    if (last?.key === key) last.list.push(p);
    else groups.push({ key, date: p.takenAt, list: [p] });
  }
  const recent = groups.slice(-12);
  const severalYears = new Set(recent.map((g) => g.key.slice(0, 4))).size > 1;
  return recent.map((g) => {
    const name = monthName.format(g.date);
    return {
      label: `${name.charAt(0).toUpperCase()}${name.slice(1)}${severalYears ? ` ${g.key.slice(0, 4)}` : ""}`,
      // Miniaturas (480 px): de sobra para fotos que caen en la mesa, y no
      // gastan lecturas del almacén.
      photos: spread(g.list, 6).map((p) => imageUrl(p.thumbId)),
    };
  });
}

/** Canciones listas para sonar en la gala. */
async function readySongs(): Promise<ShowSong[]> {
  const db = await getDb();
  return db
    .select({
      id: songs.id,
      title: songs.title,
      parts: songs.partCount,
      mime: songs.mime,
      volume: songs.volume,
      startAt: songs.startAt,
    })
    .from(songs)
    .where(and(eq(songs.ready, true), eq(songs.kind, "song")))
    .orderBy(asc(songs.createdAt));
}

/** Para los créditos: la gente, quién organiza y quién ha subido fotos. */
async function creditsInfo() {
  const db = await getDb();
  const [people, uploads] = await Promise.all([
    db
      .select({ name: users.displayName, role: users.role })
      .from(users)
      .orderBy(asc(users.displayName)),
    db
      .select({ name: users.displayName, count: count() })
      .from(photos)
      .innerJoin(users, eq(users.id, photos.userId))
      .groupBy(users.displayName)
      .orderBy(desc(count())),
  ]);
  return {
    people: people.filter((p) => p.role === "user").map((p) => p.name),
    host: people.find((p) => p.role === "admin")?.name ?? null,
    photographers: uploads.map((u) => ({ name: u.name, count: u.count })),
  };
}

/**
 * Todo lo que necesita la presentación. Sin resultados (votos a cero) para
 * quien sigue la gala en directo: se van destapando por /api/gala.
 */
export async function getPresentationData({
  withResults,
  withNotes = false,
  lite = false,
}: {
  withResults: boolean;
  withNotes?: boolean;
  /** Para móviles: miniaturas en vez de fotos grandes. */
  lite?: boolean;
}): Promise<ShowData> {
  const db = await getDb();
  const [s, cats, extra, counts, [voters], wall, credits, songList, designs, cast] = await Promise.all([
    getSettings(),
    loadCategoriesWithNominees(),
    loadGalaSlides(),
    tallyVotes(),
    db
      .select({
        n: sql<number>`count(distinct ${votes.userId})`.mapWith(Number),
      })
      .from(votes),
    db
      .select({ id: photos.thumbId })
      .from(photos)
      .orderBy(sql`random()`)
      .limit(40),
    creditsInfo(),
    readySongs(),
    loadGalaDesigns(),
    loadCast(),
  ]);
  const songIds = new Set(songList.map((x) => x.id));
  const playable = (id: string | null) => (id && songIds.has(id) ? id : null);

  const order = galaOrder(cats, extra);
  const byId = new Map(cats.map((c) => [c.id, c]));
  const inGala = order
    .filter((item) => item.type === "category")
    .map((item) => byId.get(item.id))
    .filter((c): c is CategoryRow => Boolean(c && c.nominees.length > 0));
  const showCats = inGala.map((c) => {
    const show = toShowCategory(c, counts.tally, counts.reasons, { withResults, withNotes, lite });
    return { ...show, song: playable(show.song) };
  });

  const slides: ShowSlide[] = await Promise.all(
    extra.map(async (x) => ({
      id: x.id,
      kind: x.kind,
      title: x.title,
      body: x.body,
      // Sin resultados, el premio especial también va tapado hasta su momento.
      image: x.imageId && (withResults || x.kind !== "award") ? imageUrl(x.imageId) : null,
      winnerName: withResults ? x.winnerName : "",
      winnerUserId: withResults ? (x.winnerUserId ?? null) : null,
      ...(x.kind === "photos" || x.kind === "trailer"
        ? await slidePhotos(x.folderId, lite)
        : { photos: [] as string[], ratios: [] as number[] }),
      months: x.kind === "year" ? await yearMonths(x.folderId) : [],
      song: playable(x.songId),
      design: x.kind === "design" ? x.design : null,
      notes: withNotes ? (x.design?.notes ?? "") : "",
      quiz:
        x.kind === "quiz" && x.quiz
          ? { answers: x.quiz.answers, seconds: x.quiz.seconds, correct: withResults ? x.quiz.correct : null }
          : null,
    })),
  );

  // La porra se calcula con los votos reales aunque no se enseñen.
  const porra = await computePorra(
    withResults
      ? showCats
      : inGala.map((c) =>
          toShowCategory(c, counts.tally, counts.reasons, { withResults: true, withNotes: false }),
        ),
  );

  return {
    eventName: s.eventName,
    voterCount: voters?.n ?? 0,
    photos: wall.map((p) => imageUrl(p.id)),
    categories: showCats,
    slides,
    order,
    porra: withResults ? porra.entries : [],
    porraPlayers: porra.players,
    startsAt: s.galaStartsAt?.toISOString() ?? null,
    people: credits.people,
    host: credits.host,
    photographers: credits.photographers,
    credits: creditsOf(s.credits),
    music: {
      lobby: playable(s.lobbySongId),
      credits: playable(s.creditsSongId),
      songs: songList,
      mix: { music: s.musicVolume, sfx: s.sfxVolume, fade: s.musicFade },
    },
    designs,
    capsule: await loadCapsule(),
    // Quien sigue el directo no recibe antes de tiempo frases que destripen algo.
    cast: withResults
      ? cast
      : {
          ...cast,
          lines: cast.lines.filter((l) => l.moment === 0 && !/^(res:|final$|porra$)/.test(l.galaKey)),
        },
  };
}

/** Predicciones del año pasado que se abren en esta gala. */
async function loadCapsule(): Promise<CapsuleNote[]> {
  const db = await getDb();
  const rows = await db
    .select({ name: users.displayName, text: capsuleNotes.text })
    .from(capsuleNotes)
    .innerJoin(users, eq(users.id, capsuleNotes.userId))
    .where(eq(capsuleNotes.state, "ready"))
    .orderBy(asc(capsuleNotes.createdAt))
    .limit(MAX_CAPSULE);
  return rows;
}

/** Personajes y todo lo que dicen. */
export async function loadCast(): Promise<ShowCast> {
  const db = await getDb();
  const [characters, lines, mascots] = await Promise.all([
    db
      .select({
        id: galaCharacters.id,
        name: galaCharacters.name,
        look: galaCharacters.look,
        voice: galaCharacters.voice,
      })
      .from(galaCharacters)
      .orderBy(asc(galaCharacters.createdAt)),
    db
      .select({
        characterId: galaLines.characterId,
        galaKey: galaLines.galaKey,
        moment: galaLines.moment,
        text: galaLines.text,
        size: galaLines.size,
      })
      .from(galaLines)
      .orderBy(asc(galaLines.galaKey), asc(galaLines.moment), asc(galaLines.position)),
    db.select({ key: galaMascots.galaKey, id: galaMascots.characterId }).from(galaMascots),
  ]);
  return { characters, lines, mascots: Object.fromEntries(mascots.map((m) => [m.key, m.id])) };
}

/** Voces de personas, para elegirlas en el taller. */
export async function getVoiceClones() {
  const db = await getDb();
  return db
    .select({ id: schema.voiceClones.id, name: schema.voiceClones.name })
    .from(schema.voiceClones)
    .orderBy(asc(schema.voiceClones.createdAt));
}

/** El personaje de un premio, para la página de votar. */
export async function getMascot(galaKey: string) {
  const db = await getDb();
  const [row] = await db
    .select({ name: galaCharacters.name, look: galaCharacters.look })
    .from(galaMascots)
    .innerJoin(galaCharacters, eq(galaCharacters.id, galaMascots.characterId))
    .where(eq(galaMascots.galaKey, galaKey))
    .limit(1);
  return row ?? null;
}

/** Portada, entrada de premio y despedida diseñadas a mano. */
export async function loadGalaDesigns(): Promise<ShowDesigns> {
  const db = await getDb();
  const rows = await db.select({ key: galaDesigns.key, design: galaDesigns.design }).from(galaDesigns);
  const byKey = new Map(rows.map((r) => [r.key, r.design]));
  return {
    intro: byKey.get("intro") ?? null,
    category: byKey.get("category") ?? null,
    outro: byKey.get("outro") ?? null,
  };
}

/** Esqueleto de la gala (sin fotos ni votos) para saber el orden de diapositivas. */
async function galaSkeleton(): Promise<{ slides: Slide[]; categoryIds: string[] }> {
  const db = await getDb();
  const [cats, nomineeCounts, extra, [players], voters, [capsuleCount]] = await Promise.all([
    db
      .select({
        id: categories.id,
        hideVotes: categories.hideVotes,
        liveVote: categories.liveVote,
        tier: categories.tier,
        galaPosition: sql<number>`coalesce(${categories.galaPosition}, ${categories.position})`.mapWith(Number),
        createdAt: categories.createdAt,
      })
      .from(categories),
    db
      .select({ categoryId: nominees.categoryId, n: count() })
      .from(nominees)
      .groupBy(nominees.categoryId),
    db
      .select({
        id: galaSlides.id,
        kind: galaSlides.kind,
        galaPosition: galaSlides.galaPosition,
        createdAt: galaSlides.createdAt,
      })
      .from(galaSlides),
    db
      .select({ n: sql<number>`count(distinct ${predictions.userId})`.mapWith(Number) })
      .from(predictions),
    countVoters(),
    db.select({ n: count() }).from(capsuleNotes).where(eq(capsuleNotes.state, "ready")),
  ]);
  const sizes = new Map(nomineeCounts.map((r) => [r.categoryId, r.n]));
  // Solo importan los campos que deciden qué diapositivas hay.
  const showCats = cats.map(
    (c) =>
      ({
        id: c.id,
        hideVotes: c.hideVotes,
        liveVote: c.liveVote,
        nominees: Array.from({ length: sizes.get(c.id) ?? 0 }),
      }) as unknown as ShowCategory,
  );
  const showSlides = extra.map((x) => ({ id: x.id, kind: x.kind }) as ShowSlide);
  const slides = buildSlides(
    {
      categories: showCats,
      slides: showSlides,
      order: galaOrder(cats, extra),
      porraPlayers: players?.n ?? 0,
      people: Array.from({ length: voters }, () => ""),
      capsule: Array.from({ length: Math.min(MAX_CAPSULE, capsuleCount?.n ?? 0) }, () => ({ name: "", text: "" })),
    },
    { lobby: true },
  );
  return { slides, categoryIds: cats.map((c) => c.id) };
}

/**
 * Lo que pregunta cada móvil durante la gala en directo, cada dos segundos.
 * `since`: última reacción ya vista; null al cargar la página (solo se
 * quiere saber por dónde van, no las reacciones antiguas). `asHost`: pantalla
 * grande o mando, con los resultados; un participante con permisos que la
 * sigue desde su móvil no los recibe antes de tiempo.
 */
export async function getGalaPoll(
  user: SessionUser,
  since: number | null,
  sinceMessage: number | null = null,
  asHost = false,
): Promise<GalaPoll> {
  const db = await getDb();
  const s = await getSettings();
  const isAdmin = user.role === "admin" || (asHost && user.isAdmin);
  const at = { key: s.galaKey, step: s.galaStep };

  const reactionsQuery =
    since !== null
      ? db
          .select({ id: galaReactions.id, emoji: galaReactions.emoji, userId: galaReactions.userId })
          .from(galaReactions)
          .where(gt(galaReactions.id, since))
          .orderBy(asc(galaReactions.id))
          .limit(40)
      : Promise.resolve([] as { id: number; emoji: string; userId: string }[]);
  const [reactions, [last]] = await Promise.all([
    reactionsQuery,
    db.select({ id: sql<number>`coalesce(max(${galaReactions.id}), 0)`.mapWith(Number) }).from(galaReactions),
  ]);

  const poll: GalaPoll = {
    live: s.galaLive,
    open: s.presentationUnlocked,
    key: s.galaKey,
    step: s.galaStep,
    version: s.galaVersion,
    reveal: {},
    porra: null,
    awards: {},
    reactions: reactions.map(({ userId, ...r }) => ({ ...r, mine: userId === user.id })),
    lastReaction: last?.id ?? 0,
    present: [],
    selfies: [],
    liveVote: null,
    bets: null,
    ranking: [],
    quiz: null,
    quizBoard: [],
    messages: [],
    lastMessage: 0,
    capsule: null,
  };
  if (!s.galaLive && !isAdmin) return poll;

  if (s.galaLive && s.galaKey === "lobby") {
    // Sala de espera: cada móvil que sigue la gala cuenta como presente (se
    // apunta como mucho cada 15 segundos para no escribir en cada pregunta).
    if (user.role === "user") {
      await db
        .insert(galaPresence)
        .values({ userId: user.id })
        .onConflictDoUpdate({
          target: galaPresence.userId,
          set: { seenAt: sql`now()` },
          setWhere: sql`${galaPresence.seenAt} < now() - interval '15 seconds'`,
        });
    }
    const here = await db
      .select({
        name: users.displayName,
        selfieAt: galaPresence.selfieAt,
        photoId: photos.id,
        blobPath: photos.blobPath,
        imageId: photos.imageId,
      })
      .from(galaPresence)
      .innerJoin(users, eq(users.id, galaPresence.userId))
      .leftJoin(photos, eq(photos.id, galaPresence.selfieId))
      .where(eq(users.role, "user"))
      .orderBy(asc(galaPresence.joinedAt));
    poll.present = here.map((h) => h.name);
    poll.selfies = here
      .flatMap((h) =>
        h.photoId && h.selfieAt
          ? [{ name: h.name, at: h.selfieAt.getTime(), photo: photoFullUrl({ id: h.photoId, blobPath: h.blobPath, imageId: h.imageId }) }]
          : [],
      )
      .sort((a, b) => a.at - b.at);
  }

  const { slides, categoryIds } = await galaSkeleton();
  const revealIds = isAdmin ? categoryIds : revealedCategoryIds(slides, at);
  const { tally, reasons } = await tallyVotes(revealIds);

  if (revealIds.length) {
    const noms = await db
      .select({ id: nominees.id, categoryId: nominees.categoryId })
      .from(nominees)
      .where(inArray(nominees.categoryId, revealIds));
    const reveal: GalaReveal = {};
    for (const n of noms) {
      const entry = (reveal[n.categoryId] ??= { votes: {}, reasons: {} });
      entry.votes[n.id] = tally.get(n.id) ?? 0;
      const list = reasons.get(n.id);
      if (list) entry.reasons[n.id] = list;
    }
    poll.reveal = reveal;
  }

  const awardIds = isAdmin
    ? slides.flatMap((x) => (x.kind === "custom" && x.slide.kind === "award" ? [x.slide.id] : []))
    : revealedAwardIds(slides, at);
  if (awardIds.length) {
    const rows = await db
      .select({
        id: galaSlides.id,
        winnerName: galaSlides.winnerName,
        winnerUserId: galaSlides.winnerUserId,
        imageId: galaSlides.imageId,
      })
      .from(galaSlides)
      .where(inArray(galaSlides.id, awardIds));
    for (const row of rows) {
      poll.awards[row.id] = {
        winnerName: row.winnerName,
        winnerUserId: row.winnerUserId,
        image: row.imageId ? imageUrl(row.imageId) : null,
      };
    }
  }

  if (porraRevealed(slides, at)) {
    const [cats, counts] = await Promise.all([loadCategoriesWithNominees(), tallyVotes()]);
    const show = cats
      .filter((c) => c.nominees.length > 0)
      .map((c) =>
        toShowCategory(c, counts.tally, counts.reasons, { withResults: true, withNotes: false }),
      );
    poll.porra = (await computePorra(show)).entries;
  }

  const current = slides.find((slide) => slide.key === s.galaKey);
  if (s.galaLive) {
    await Promise.all([
      addBets(poll, user, slides, at, current, tally),
      addQuiz(poll, user, slides, at, current, s.galaMovedAt),
      addMessages(poll, user, sinceMessage),
      addCapsule(poll, user, current),
    ]);
  }
  if (current?.kind === "vote" && s.galaLive) {
    const categoryId = current.category.id;
    const [[voted], [mine], voterTotal] = await Promise.all([
      db.select({ n: count() }).from(votes).where(eq(votes.categoryId, categoryId)),
      db
        .select({ nomineeId: votes.nomineeId })
        .from(votes)
        .where(and(eq(votes.categoryId, categoryId), eq(votes.userId, user.id)))
        .limit(1),
      countVoters(),
    ]);
    poll.liveVote = {
      categoryId,
      voters: voted?.n ?? 0,
      total: voterTotal,
      mine: mine?.nomineeId ?? null,
    };
  }

  return poll;
}

/** Milisegundos para responder (con un poco de margen por la red). */
const QUIZ_GRACE = 1500;

/** Quiz: la pregunta en pantalla y la clasificación. */
async function addQuiz(
  poll: GalaPoll,
  user: SessionUser,
  slides: Slide[],
  at: { key: string; step: number },
  current: Slide | undefined,
  movedAt: Date | null,
) {
  const db = await getDb();
  const done = revealedQuizIds(slides, at);
  if (done.length) {
    const rows = await db
      .select({
        userId: quizAnswers.userId,
        name: users.displayName,
        points: sql<number>`sum(${quizAnswers.points})`.mapWith(Number),
      })
      .from(quizAnswers)
      .innerJoin(users, eq(users.id, quizAnswers.userId))
      .where(inArray(quizAnswers.slideId, done))
      .groupBy(quizAnswers.userId, users.displayName);
    poll.quizBoard = rows
      .map((r) => ({ name: r.name, points: r.points, me: r.userId === user.id }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "es"));
  }

  if (current?.kind !== "custom" || current.slide.kind !== "quiz") return;
  const slideId = current.slide.id;
  const [[spec], answers, total] = await Promise.all([
    db.select({ quiz: galaSlides.quiz }).from(galaSlides).where(eq(galaSlides.id, slideId)).limit(1),
    db
      .select({ userId: quizAnswers.userId, answer: quizAnswers.answer, points: quizAnswers.points })
      .from(quizAnswers)
      .where(eq(quizAnswers.slideId, slideId)),
    countVoters(),
  ]);
  const quiz = spec?.quiz;
  if (!quiz) return;
  const elapsed = movedAt ? Date.now() - movedAt.getTime() : 0;
  const revealed = at.step >= 1;
  const mine = answers.find((a) => a.userId === user.id);
  const counts = quiz.answers.map((_, i) => answers.filter((a) => a.answer === i).length);
  poll.quiz = {
    slideId,
    open: !revealed && elapsed <= quiz.seconds * 1000 + QUIZ_GRACE,
    remaining: revealed ? 0 : Math.max(0, quiz.seconds * 1000 - elapsed),
    answered: answers.length,
    total,
    mine: mine?.answer ?? null,
    counts: revealed ? counts : null,
    correct: revealed ? quiz.correct : null,
    myPoints: revealed ? (mine?.points ?? 0) : null,
  };
}

/** Muro: mensajes nuevos desde el último que vio este móvil. */
async function addMessages(poll: GalaPoll, user: SessionUser, since: number | null) {
  const db = await getDb();
  const [[last], rows] = await Promise.all([
    db.select({ id: sql<number>`coalesce(max(${galaMessages.id}), 0)`.mapWith(Number) }).from(galaMessages),
    since === null
      ? Promise.resolve([])
      : db
          .select({ id: galaMessages.id, userId: galaMessages.userId, name: users.displayName, text: galaMessages.text })
          .from(galaMessages)
          .innerJoin(users, eq(users.id, galaMessages.userId))
          .where(gt(galaMessages.id, since))
          .orderBy(asc(galaMessages.id))
          .limit(12),
  ]);
  poll.lastMessage = last?.id ?? 0;
  poll.messages = rows.map(({ userId, ...m }) => ({ ...m, mine: userId === user.id }));
}

/** Cápsula del tiempo: mientras está en pantalla la diapositiva para escribir. */
async function addCapsule(poll: GalaPoll, user: SessionUser, current: Slide | undefined) {
  if (current?.kind !== "custom" || current.slide.kind !== "capsule") return;
  const db = await getDb();
  const rows = await db
    .select({ userId: capsuleNotes.userId, text: capsuleNotes.text })
    .from(capsuleNotes)
    .where(eq(capsuleNotes.state, "sealed"));
  poll.capsule = { sealed: rows.length, mine: rows.find((r) => r.userId === user.id)?.text ?? null };
}

/**
 * Apuestas en directo: las del premio en pantalla (cuántas por nominado y la
 * mía) y el ranking de aciertos en los premios ya destapados.
 */
async function addBets(
  poll: GalaPoll,
  user: SessionUser,
  slides: Slide[],
  at: { key: string; step: number },
  current: Slide | undefined,
  tally: Map<string, number>,
) {
  const db = await getDb();
  const revealed = revealedCategoryIds(slides, at);
  const onScreen =
    current && (current.kind === "category" || current.kind === "vote" || current.kind === "nominees" || current.kind === "results")
      ? current.category.id
      : null;
  const ids = [...new Set([...revealed, ...(onScreen ? [onScreen] : [])])];
  if (ids.length === 0) return;
  const [rows, noms] = await Promise.all([
    db
      .select({
        categoryId: galaBets.categoryId,
        userId: galaBets.userId,
        nomineeId: galaBets.nomineeId,
        name: users.displayName,
      })
      .from(galaBets)
      .innerJoin(users, eq(users.id, galaBets.userId))
      .where(inArray(galaBets.categoryId, ids)),
    db
      .select({ id: nominees.id, categoryId: nominees.categoryId })
      .from(nominees)
      .where(inArray(nominees.categoryId, revealed.length ? revealed : ["00000000-0000-0000-0000-000000000000"])),
  ]);

  // Ganadores de lo ya destapado (con empate, cuentan todos).
  const winners = new Map<string, Set<string>>();
  const byCategory = new Map<string, string[]>();
  for (const n of noms) byCategory.set(n.categoryId, [...(byCategory.get(n.categoryId) ?? []), n.id]);
  for (const [categoryId, list] of byCategory) {
    const max = Math.max(0, ...list.map((id) => tally.get(id) ?? 0));
    winners.set(categoryId, new Set(max > 0 ? list.filter((id) => (tally.get(id) ?? 0) === max) : []));
  }
  const won = (r: { categoryId: string; nomineeId: string }) => winners.get(r.categoryId)?.has(r.nomineeId) ?? false;

  if (onScreen) {
    const here = rows.filter((r) => r.categoryId === onScreen);
    const counts: Record<string, number> = {};
    for (const r of here) counts[r.nomineeId] = (counts[r.nomineeId] ?? 0) + 1;
    poll.bets = {
      categoryId: onScreen,
      open: current?.kind === "nominees" ? at.step === 0 : current?.kind !== "results",
      counts,
      total: here.length,
      mine: here.find((r) => r.userId === user.id)?.nomineeId ?? null,
      right: winners.has(onScreen) ? here.filter(won).map((r) => r.name) : null,
    };
  }

  const hits = new Map<string, { name: string; hits: number; me: boolean }>();
  for (const r of rows) {
    if (!winners.has(r.categoryId)) continue;
    const entry = hits.get(r.userId) ?? { name: r.name, hits: 0, me: r.userId === user.id };
    if (won(r)) entry.hits += 1;
    hits.set(r.userId, entry);
  }
  poll.ranking = [...hits.values()].sort((a, b) => b.hits - a.hits || a.name.localeCompare(b.name, "es"));
}

/** Datos del panel de la gala: orden, diapositivas propias y música. */
export async function getGalaEditor() {
  const db = await getDb();
  const [cats, extra, folders, songList, people, s] = await Promise.all([
    loadCategoriesWithNominees(),
    loadGalaSlides(),
    db
      .select({ id: albumFolders.id, name: albumFolders.name })
      .from(albumFolders)
      .orderBy(asc(albumFolders.name)),
    db
      .select({
        id: songs.id,
        title: songs.title,
        bytes: songs.bytes,
        ready: songs.ready,
        parts: songs.partCount,
        mime: songs.mime,
        volume: songs.volume,
        startAt: songs.startAt,
      })
      .from(songs)
      .where(eq(songs.kind, "song"))
      .orderBy(asc(songs.createdAt)),
    getMembers(),
    getSettings(),
  ]);
  const byCat = new Map(cats.map((c) => [c.id, c]));
  const bySlide = new Map(extra.map((x) => [x.id, x]));
  const items = galaOrder(cats, extra).map((item) => {
    if (item.type === "category") {
      const c = byCat.get(item.id)!;
      return {
        type: "category" as const,
        id: c.id,
        title: c.title,
        nomineeCount: c.nominees.length,
        liveVote: c.liveVote,
        hideVotes: c.hideVotes,
        revealStyle: c.revealStyle,
        presenter: c.presenter,
        songId: c.songId,
        tier: c.tier,
      };
    }
    const x = bySlide.get(item.id)!;
    return {
      type: "slide" as const,
      id: x.id,
      kind: x.kind,
      title: x.title,
      body: x.body,
      folderId: x.folderId,
      imageId: x.imageId,
      winnerName: x.winnerName,
      winnerUserId: x.winnerUserId,
      songId: x.songId,
      design: x.design,
      quiz: x.quiz ?? null,
    };
  });
  return {
    items,
    folders,
    songs: songList,
    people,
    lobbySongId: s.lobbySongId,
    creditsSongId: s.creditsSongId,
    mix: { music: s.musicVolume, sfx: s.sfxVolume, fade: s.musicFade },
    credits: creditsOf(s.credits),
    designs: await loadGalaDesigns(),
  };
}

/** Editor de una diapositiva libre: ella y el guion entero (para la columna de miniaturas). */
/** Lo que necesita cualquier editor de diapositivas: el guion entero, vídeos y campos de muestra. */
async function designEditorContext() {
  const db = await getDb();
  const [s, cats, extra, clips, designs, counts, [voters]] = await Promise.all([
    getSettings(),
    loadCategoriesWithNominees(),
    loadGalaSlides(),
    db
      .select({ id: songs.id, title: songs.title, mime: songs.mime, parts: songs.partCount, bytes: songs.bytes })
      .from(songs)
      .where(and(eq(songs.kind, "clip"), eq(songs.ready, true)))
      .orderBy(asc(songs.createdAt)),
    loadGalaDesigns(),
    tallyVotes(),
    db.select({ n: sql<number>`count(distinct ${votes.userId})`.mapWith(Number) }).from(votes),
  ]);
  const order = galaOrder(cats, extra);
  const byCat = new Map(cats.map((c) => [c.id, c]));
  const bySlide = new Map(extra.map((x) => [x.id, x]));
  const nomineeCount = new Map((await loadNomineeCounts()).map((x) => [x.categoryId, x.n]));
  // Como en la gala: solo cuentan los premios con nominados.
  const total = order.filter((i) => i.type === "category" && (nomineeCount.get(i.id) ?? 0) > 0).length;
  let votesTotal = 0;
  for (const n of counts.tally.values()) votesTotal += n;
  const totals = { eventName: s.eventName, categories: total, voters: voters?.n ?? 0, votes: votesTotal };
  const fieldsOf = (c: (typeof cats)[number], index: number) =>
    categoryFields(
      {
        title: c.title,
        description: c.description,
        nominees: 0,
        presenter: c.presenter,
        image: c.thumbnailId ? imageUrl(c.thumbnailId) : null,
        background: c.background,
      },
      index,
      total,
      s.eventName,
    );
  let index = 0;
  const middle: GuionItem[] = order.map((item) => {
    if (item.type === "category") {
      const c = byCat.get(item.id)!;
      const count = nomineeCount.get(c.id) ?? 0;
      const fields = fieldsOf(c, count > 0 ? index++ : index);
      fields.text.nominados = String(nomineeCount.get(c.id) ?? 0);
      return {
        type: "category",
        id: c.id,
        title: c.title,
        kind: "category",
        design: designs.category,
        fields,
        href: "/creacion/gala/especial/category",
      };
    }
    const x = bySlide.get(item.id)!;
    return {
      type: "slide",
      id: x.id,
      title: x.title,
      kind: x.kind,
      design: x.kind === "design" ? x.design : null,
      fields: null,
      href: x.kind === "design" ? `/creacion/gala/diapositiva/${x.id}` : null,
    };
  });
  const guion: GuionItem[] = [
    {
      type: "fixed",
      id: "intro",
      title: FIXED_TITLE.intro,
      kind: "intro",
      design: designs.intro,
      fields: introFields(totals),
      href: "/creacion/gala/especial/intro",
    },
    ...middle,
    {
      type: "fixed",
      id: "outro",
      title: FIXED_TITLE.outro,
      kind: "outro",
      design: designs.outro,
      fields: outroFields(totals),
      href: "/creacion/gala/especial/outro",
    },
  ];
  // Muestra para el editor de la entrada de premio: el primero que haya.
  const firstCategory = middle.find((x) => x.type === "category");
  const samples: Record<FixedKey, DesignFields> = {
    intro: introFields(totals),
    outro: outroFields(totals),
    category:
      firstCategory?.fields ??
      categoryFields(
        { title: "Nombre del premio", description: "", nominees: 0, presenter: "", image: null, background: null },
        0,
        1,
        s.eventName,
      ),
  };
  return { guion, clips, designs, samples };
}

async function loadNomineeCounts() {
  const db = await getDb();
  return db
    .select({ categoryId: nominees.categoryId, n: count() })
    .from(nominees)
    .groupBy(nominees.categoryId);
}

/** Editor de una diapositiva libre: ella y el guion entero (para la columna de miniaturas). */
export async function getDesignEditor(id: string) {
  if (!isUuid(id)) return null;
  const db = await getDb();
  const [slide] = await db
    .select({ id: galaSlides.id, title: galaSlides.title, design: galaSlides.design })
    .from(galaSlides)
    .where(and(eq(galaSlides.id, id), eq(galaSlides.kind, "design")))
    .limit(1);
  if (!slide?.design) return null;
  const { guion, clips } = await designEditorContext();
  return { id: slide.id, title: slide.title, design: slide.design, guion, clips };
}

/** Editor de la portada, la entrada de premio o la despedida. Sin diseño, empieza por uno parecido al automático. */
export async function getFixedDesignEditor(key: FixedKey) {
  const { guion, clips, designs, samples } = await designEditorContext();
  const design = designs[key];
  return { key, design: design ?? defaultFixedDesign(key), exists: design !== null, guion, clips, fields: samples[key] };
}

/* ───────────── Propuestas ───────────── */

/** Categorías donde se puede proponer un nominado (las de directo son sorpresa). */
export async function getProposableCategories() {
  const db = await getDb();
  return db
    .select({ id: categories.id, title: categories.title })
    .from(categories)
    .where(eq(categories.liveVote, false))
    .orderBy(asc(categories.position), asc(categories.createdAt));
}

export async function getMyProposals(userId: string) {
  const db = await getDb();
  return db
    .select({
      id: proposals.id,
      kind: proposals.kind,
      title: proposals.title,
      reason: proposals.reason,
      status: proposals.status,
      categoryTitle: categories.title,
    })
    .from(proposals)
    .leftJoin(categories, eq(categories.id, proposals.categoryId))
    .where(eq(proposals.userId, userId))
    .orderBy(desc(proposals.createdAt));
}

export async function getPendingProposals() {
  const db = await getDb();
  return db
    .select({
      id: proposals.id,
      kind: proposals.kind,
      title: proposals.title,
      reason: proposals.reason,
      categoryTitle: categories.title,
      author: users.displayName,
    })
    .from(proposals)
    .innerJoin(users, eq(users.id, proposals.userId))
    .leftJoin(categories, eq(categories.id, proposals.categoryId))
    .where(eq(proposals.status, "pending"))
    .orderBy(asc(proposals.createdAt));
}

/* ───────────── Ediciones pasadas ───────────── */

export type EditionMascot = { name: string; look: CharacterLook };

export type EditionSummary = {
  eventName: string;
  voterCount: number;
  categories: {
    title: string;
    winners: { name: string; image: string | null; votes: number }[];
    totalVotes: number;
    hideVotes: boolean;
    /** Todos los nominados (las ediciones antiguas no lo tienen). */
    nominees?: { name: string; userId: string | null; won: boolean }[];
    /** El personaje del premio aquel año. */
    mascot?: EditionMascot | null;
  }[];
  awards: {
    title: string;
    winnerName: string;
    image: string | null;
    userId?: string | null;
    mascot?: EditionMascot | null;
  }[];
  porraWinner: string | null;
};

const IMAGE_URL = /^\/api\/images\/([0-9a-f-]{36})$/;

/** Foto fija de los resultados actuales, para guardarla como edición pasada. */
export async function buildEditionSnapshot(): Promise<{
  summary: EditionSummary;
  imageIds: string[];
}> {
  const db = await getDb();
  const [data, awardPeople] = await Promise.all([
    getPresentationData({ withResults: true }),
    db.select({ id: galaSlides.id, userId: galaSlides.winnerUserId }).from(galaSlides),
  ]);
  const awardUser = new Map(awardPeople.map((a) => [a.id, a.userId]));
  const imageIds = new Set<string>();
  const keep = (url: string | null) => {
    const match = url ? IMAGE_URL.exec(url) : null;
    if (match) imageIds.add(match[1]);
    return match ? url : null;
  };
  const mascot = (key: string): EditionMascot | null => {
    const c = mascotOf(data.cast, key);
    for (const image of lookImages(c?.look)) imageIds.add(image);
    return c && { name: c.name, look: c.look };
  };
  const best = data.porra[0]?.points ?? 0;
  const summary: EditionSummary = {
    eventName: data.eventName,
    voterCount: data.voterCount,
    categories: data.categories.map((c) => {
      const winners = winnersOf(c);
      return {
        title: c.title,
        winners: winners.map((w) => ({ name: w.name, image: keep(w.image), votes: w.votes })),
        totalVotes: c.totalVotes,
        hideVotes: c.hideVotes,
        nominees: c.nominees.map((n) => ({
          name: n.name,
          userId: n.userId,
          won: winners.includes(n),
        })),
        mascot: mascot(`cat:${c.id}`),
      };
    }),
    awards: data.slides
      .filter((x) => x.kind === "award")
      .map((x) => ({
        title: x.title,
        winnerName: x.winnerName,
        image: keep(x.image),
        userId: awardUser.get(x.id) ?? null,
        mascot: mascot(`slide:${x.id}`),
      })),
    porraWinner:
      best > 0
        ? data.porra
            .filter((p) => p.points === best)
            .map((p) => p.name)
            .join(", ")
        : null,
  };
  return { summary, imageIds: [...imageIds] };
}

export async function getEditions() {
  const db = await getDb();
  const rows = await db
    .select({ id: editions.id, name: editions.name, data: editions.data, closedAt: editions.closedAt })
    .from(editions)
    .orderBy(desc(editions.closedAt));
  return rows.map((r) => {
    const data = r.data as Partial<EditionSummary>;
    return {
      ...r,
      data: { categories: [], awards: [], porraWinner: null, voterCount: 0, eventName: r.name, ...data },
    };
  });
}

/* ───────────── Salón de la fama ───────────── */

export type FameEntry = {
  key: string;
  name: string;
  /** Es alguien del grupo (tiene cuenta). */
  member: boolean;
  wins: { edition: string; title: string }[];
  nominations: number;
  /** Ediciones en las que ha salido nominado o ha ganado. */
  editions: number;
};

/** Nombre comparable: sin tildes, mayúsculas ni espacios de más. */
function nameKey(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * Nominaciones y premios de todas las ediciones. Un nominado vinculado a una
 * cuenta cuenta para esa persona; uno sin vincular, por su nombre (y si se
 * llama igual que alguien del grupo, para esa persona).
 */
export async function getHallOfFame({
  withCurrentResults,
}: {
  /** Contar los ganadores de este año (solo cuando ya se pueden ver). */
  withCurrentResults: boolean;
}): Promise<FameEntry[]> {
  const db = await getDb();
  const [members, past, s, cats, extra] = await Promise.all([
    db.select({ id: users.id, displayName: users.displayName }).from(users),
    getEditions(),
    getSettings(),
    loadCategoriesWithNominees(),
    loadGalaSlides(),
  ]);

  const memberById = new Map(members.map((m) => [m.id, m.displayName]));
  const byName = new Map<string, string | null>();
  for (const m of members) {
    const key = nameKey(m.displayName);
    // Si dos personas se llaman igual, no se adivina cuál es.
    byName.set(key, byName.has(key) ? null : m.id);
  }

  const entries = new Map<string, FameEntry & { seen: Set<string> }>();
  function entryFor(name: string, userId: string | null | undefined) {
    const linked = userId && memberById.has(userId) ? userId : (byName.get(nameKey(name)) ?? null);
    const key = linked ? `u:${linked}` : `n:${nameKey(name)}`;
    let entry = entries.get(key);
    if (!entry) {
      entry = {
        key,
        name: linked ? memberById.get(linked)! : name.trim(),
        member: Boolean(linked),
        wins: [],
        nominations: 0,
        editions: 0,
        seen: new Set(),
      };
      entries.set(key, entry);
    }
    return entry;
  }
  function mark(entry: FameEntry & { seen: Set<string> }, edition: string) {
    if (!entry.seen.has(edition)) {
      entry.seen.add(edition);
      entry.editions += 1;
    }
  }

  // Este año: nominaciones siempre (están en Votar); las de votación en
  // directo y los ganadores, solo cuando ya se han visto.
  const current = s.eventName;
  const visibleCats = cats.filter((c) => c.nominees.length > 0 && (withCurrentResults || !c.liveVote));
  let winnersByCategory = new Map<string, Set<string>>();
  if (withCurrentResults) {
    const { tally } = await tallyVotes();
    winnersByCategory = new Map(
      visibleCats.map((c) => {
        const max = Math.max(0, ...c.nominees.map((n) => tally.get(n.id) ?? 0));
        return [
          c.id,
          new Set(max > 0 ? c.nominees.filter((n) => (tally.get(n.id) ?? 0) === max).map((n) => n.id) : []),
        ];
      }),
    );
  }
  for (const c of visibleCats) {
    for (const n of c.nominees) {
      const entry = entryFor(n.name, n.userId);
      entry.nominations += 1;
      mark(entry, `now`);
      if (winnersByCategory.get(c.id)?.has(n.id)) entry.wins.push({ edition: current, title: c.title });
    }
  }
  if (withCurrentResults) {
    for (const x of extra) {
      if (x.kind !== "award" || !x.winnerName) continue;
      const entry = entryFor(x.winnerName, x.winnerUserId);
      entry.wins.push({ edition: current, title: x.title });
      mark(entry, "now");
    }
  }

  // Ediciones pasadas.
  for (const e of past) {
    for (const c of e.data.categories) {
      if (c.nominees) {
        for (const n of c.nominees) {
          const entry = entryFor(n.name, n.userId);
          entry.nominations += 1;
          mark(entry, e.id);
          if (n.won) entry.wins.push({ edition: e.name, title: c.title });
        }
      } else {
        // Ediciones antiguas: solo se guardaron los ganadores.
        for (const w of c.winners) {
          const entry = entryFor(w.name, null);
          entry.nominations += 1;
          mark(entry, e.id);
          entry.wins.push({ edition: e.name, title: c.title });
        }
      }
    }
    for (const a of e.data.awards) {
      if (!a.winnerName) continue;
      const entry = entryFor(a.winnerName, a.userId);
      entry.wins.push({ edition: e.name, title: a.title });
      mark(entry, e.id);
    }
  }

  return [...entries.values()]
    .map((e) => ({
      key: e.key,
      name: e.name,
      member: e.member,
      wins: e.wins,
      nominations: e.nominations,
      editions: e.editions,
    }))
    .filter((e) => e.name && (e.nominations > 0 || e.wins.length > 0))
    .sort(
      (a, b) =>
        b.wins.length - a.wins.length ||
        b.nominations - a.nominations ||
        a.name.localeCompare(b.name, "es"),
    );
}

/* ───────────── Álbum ───────────── */

export async function getAlbum(me: string): Promise<{
  photos: AlbumPhoto[];
  folders: AlbumFolder[];
  people: AlbumPerson[];
}> {
  const db = await getDb();
  const [rows, folders, people, reactions, tags] = await Promise.all([
    db
      .select({
        id: photos.id,
        blobPath: photos.blobPath,
        imageId: photos.imageId,
        thumbId: photos.thumbId,
        width: photos.width,
        height: photos.height,
        takenAt: photos.takenAt,
        uploaderId: photos.userId,
        folderId: photos.folderId,
      })
      .from(photos)
      .orderBy(desc(photos.takenAt), desc(photos.createdAt)),
    db
      .select({
        id: albumFolders.id,
        name: albumFolders.name,
        createdBy: albumFolders.createdBy,
      })
      .from(albumFolders)
      .orderBy(asc(albumFolders.createdAt)),
    db
      .select({ id: users.id, displayName: users.displayName })
      .from(users)
      .orderBy(asc(users.displayName)),
    db
      .select({ photoId: photoReactions.photoId, userId: photoReactions.userId, emoji: photoReactions.emoji })
      .from(photoReactions),
    db.select({ photoId: photoPeople.photoId, userId: photoPeople.userId }).from(photoPeople),
  ]);

  const byPhoto = new Map<string, { reactions: AlbumPhoto["reactions"]; loves: number; mine: PhotoReaction | null }>();
  for (const r of reactions) {
    const emoji = r.emoji as PhotoReaction;
    const entry = byPhoto.get(r.photoId) ?? { reactions: {}, loves: 0, mine: null };
    entry.reactions[emoji] = (entry.reactions[emoji] ?? 0) + 1;
    entry.loves += 1;
    if (r.userId === me) entry.mine = emoji;
    byPhoto.set(r.photoId, entry);
  }
  const tagged = new Map<string, string[]>();
  for (const t of tags) tagged.set(t.photoId, [...(tagged.get(t.photoId) ?? []), t.userId]);

  return {
    photos: rows.map(({ blobPath, imageId, ...r }) => ({
      ...r,
      // Grande en Blob (producción) o en la base (desarrollo).
      full: photoFullUrl({ id: r.id, blobPath, imageId }),
      takenAt: r.takenAt.toISOString(),
      reactions: byPhoto.get(r.id)?.reactions ?? {},
      loves: byPhoto.get(r.id)?.loves ?? 0,
      mine: byPhoto.get(r.id)?.mine ?? null,
      people: tagged.get(r.id) ?? [],
    })),
    folders,
    people,
  };
}

/* ───────────── Recuerdo de la noche ───────────── */

export type Keepsake = {
  eventName: string;
  voters: number;
  votes: number;
  reactions: number;
  winners: { key: string; category: string; winner: string; image: string | null; special: boolean }[];
  porra: string | null;
  /** Quien más puntos sacó en el quiz. */
  quiz: { name: string; points: number } | null;
  /** Lo que se escribió en el muro durante la gala. */
  messages: { name: string; text: string }[];
  /** Diapositivas con más reacciones, con sus emojis más usados. */
  moments: { key: string; label: string; total: number; emojis: { emoji: string; n: number }[] }[];
  /** «Por qué» anónimos de quienes votaron a los ganadores. */
  quotes: { text: string; winner: string; category: string }[];
  photos: { id: string; thumb: string; full: string; width: number; height: number; loves: number }[];
};

/** Todo lo que sale en /recuerdo: ganadores, momentos, frases y fotos. */
export async function getKeepsake(): Promise<Keepsake> {
  const db = await getDb();
  const [data, settingsRow, momentRows, photoRows, [quizTop], wallRows] = await Promise.all([
    getPresentationData({ withResults: true }),
    getSettings(),
    db.select({ galaKey: galaMoments.galaKey, emoji: galaMoments.emoji, n: galaMoments.n }).from(galaMoments),
    db
      .select({
        id: photos.id,
        blobPath: photos.blobPath,
        imageId: photos.imageId,
        thumbId: photos.thumbId,
        width: photos.width,
        height: photos.height,
        loves: sql<number>`(select count(*) from photo_reactions r where r.photo_id = ${photos.id})`.mapWith(Number),
      })
      .from(photos)
      .where(sql`exists (select 1 from photo_reactions r where r.photo_id = ${photos.id})`)
      .orderBy(desc(sql`(select count(*) from photo_reactions r where r.photo_id = ${photos.id})`), desc(photos.takenAt))
      .limit(9),
    db
      .select({ name: users.displayName, points: sql<number>`sum(${quizAnswers.points})`.mapWith(Number) })
      .from(quizAnswers)
      .innerJoin(users, eq(users.id, quizAnswers.userId))
      .groupBy(users.displayName)
      .orderBy(desc(sql`sum(${quizAnswers.points})`))
      .limit(1),
    db
      .select({ name: users.displayName, text: galaMessages.text })
      .from(galaMessages)
      .innerJoin(users, eq(users.id, galaMessages.userId))
      .orderBy(desc(galaMessages.id))
      .limit(12),
  ]);

  const winners: Keepsake["winners"] = [];
  const quotes: Keepsake["quotes"] = [];
  let votes = 0;
  for (const c of data.categories) {
    for (const n of c.nominees) votes += n.votes;
    const top = winnersOf(c);
    if (!top.length) continue;
    winners.push({
      key: c.id,
      category: c.title,
      winner: joinNames(top.map((w) => w.name)),
      image: top[0].image,
      special: false,
    });
    for (const w of top) {
      const said = w.reasons.find((r) => r.trim().length >= 4);
      if (said) quotes.push({ text: said.trim(), winner: w.name, category: c.title });
    }
  }
  for (const a of data.slides) {
    if (a.kind !== "award") continue;
    winners.push({ key: a.id, category: a.title, winner: a.winnerName, image: a.image, special: true });
  }

  const best = data.porra[0]?.points ?? 0;
  const porra = best > 0 ? joinNames(data.porra.filter((x) => x.points === best).map((x) => x.name)) : null;

  // Cada reacción se apuntó en la diapositiva que estaba en pantalla.
  const labels = new Map(buildSlides(data).map((sl) => [sl.key, slideLabel(sl)]));
  const byKey = new Map<string, { emoji: string; n: number }[]>();
  let reactions = 0;
  for (const m of momentRows) {
    reactions += m.n;
    if (!labels.has(m.galaKey)) continue;
    byKey.set(m.galaKey, [...(byKey.get(m.galaKey) ?? []), { emoji: m.emoji, n: m.n }]);
  }
  const moments = [...byKey]
    .map(([key, emojis]) => ({
      key,
      label: labels.get(key)!,
      total: emojis.reduce((t, e) => t + e.n, 0),
      emojis: emojis.sort((a, b) => b.n - a.n).slice(0, 3),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 3);

  return {
    eventName: settingsRow.eventName,
    voters: data.voterCount,
    votes,
    reactions,
    winners,
    porra,
    quiz: quizTop && quizTop.points > 0 ? quizTop : null,
    messages: wallRows.reverse(),
    moments,
    quotes: quotes.slice(0, 6),
    photos: photoRows.map((p) => ({
      id: p.id,
      thumb: imageUrl(p.thumbId),
      full: photoFullUrl(p),
      width: p.width,
      height: p.height,
      loves: p.loves,
    })),
  };
}

/** Cifras locas de la noche y tomas falsas, para los créditos de la gala. */
export async function getCreditStats(): Promise<CreditStats> {
  const db = await getDb();
  const [senders, moments, [tagged], bloopers] = await Promise.all([
    db
      .select({ name: users.displayName, emoji: galaReactions.emoji, n: count() })
      .from(galaReactions)
      .innerJoin(users, eq(users.id, galaReactions.userId))
      .groupBy(users.displayName, galaReactions.emoji),
    db
      .select({ key: galaMoments.galaKey, n: sql<number>`sum(${galaMoments.n})`.mapWith(Number) })
      .from(galaMoments)
      .groupBy(galaMoments.galaKey)
      .orderBy(desc(sql`sum(${galaMoments.n})`))
      .limit(3),
    db
      .select({ name: users.displayName, n: count() })
      .from(photoPeople)
      .innerJoin(users, eq(users.id, photoPeople.userId))
      .groupBy(users.displayName)
      .orderBy(desc(count()))
      .limit(1),
    db
      .select({
        id: photos.id,
        blobPath: photos.blobPath,
        imageId: photos.imageId,
        n: count(),
      })
      .from(photoReactions)
      .innerJoin(photos, eq(photos.id, photoReactions.photoId))
      .where(eq(photoReactions.emoji, "😂"))
      .groupBy(photos.id, photos.blobPath, photos.imageId)
      .orderBy(desc(count()), desc(photos.takenAt))
      .limit(6),
  ]);

  // Por emoji, quién más lo mandó; primero los emojis más usados.
  const byEmoji = new Map<string, { total: number; top: { name: string; n: number } }>();
  let totalReactions = 0;
  for (const r of senders) {
    totalReactions += r.n;
    const entry = byEmoji.get(r.emoji) ?? { total: 0, top: { name: r.name, n: 0 } };
    entry.total += r.n;
    if (r.n > entry.top.n) entry.top = { name: r.name, n: r.n };
    byEmoji.set(r.emoji, entry);
  }
  return {
    senders: [...byEmoji]
      .sort((a, b) => b[1].total - a[1].total)
      .filter(([, e]) => e.top.n >= 3)
      .slice(0, 3)
      .map(([emoji, e]) => ({ name: e.top.name, emoji, n: e.top.n })),
    totalReactions,
    moments,
    tagged: tagged && tagged.n >= 3 ? tagged : null,
    bloopers: bloopers.map((b) => ({ photo: photoFullUrl(b), n: b.n })),
  };
}
