import "server-only";
import { and, asc, count, desc, eq, gt, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { cache } from "react";
import type { SessionUser } from "./auth";
import { getDb, schema } from "./db";
import {
  buildSlides,
  porraRevealed,
  revealedAwardIds,
  revealedCategoryIds,
  type Slide,
  winnersOf,
} from "./gala";
import {
  type AlbumFolder,
  type AlbumPerson,
  type AlbumPhoto,
  type CategoryCardView,
  type GalaPoll,
  type GalaReveal,
  imageUrl,
  type NomineeView,
  type PorraEntry,
  type RevealStyle,
  type ShowCategory,
  type ShowData,
  type ShowItem,
  type ShowSlide,
} from "./types";

const {
  albumFolders,
  categories,
  editions,
  galaReactions,
  galaSlides,
  nominees,
  photos,
  predictions,
  proposals,
  settings,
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
  return { id: n.id, name: n.name, achievement: n.achievement, imageId: n.imageId, photoId: n.photoId };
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
    hideVotes: c.hideVotes,
    notes: c.notes,
    liveVote: c.liveVote,
    background: background ? photoFullUrl(background) : null,
    backgroundThumb: background ? imageUrl(background.thumbId) : null,
    backgroundPhotoId: c.backgroundPhotoId,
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
  return cats
    .filter((c) => c.nominees.length > 0 && (includeLive || !c.liveVote))
    .map((c) => ({
      id: c.id,
      title: c.title,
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
          role: users.role,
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
    })),
    /** Categorías que se votan en la zona de votación (sin las de directo). */
    votableCount: cats.filter((c) => !c.liveVote && c.nominees.length > 0).length,
    people: people.map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.displayName,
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

/** Orden de la gala: categorías y diapositivas propias según su posición. */
function galaOrder(
  cats: { id: string; galaPosition: number; createdAt: Date }[],
  slides: { id: string; galaPosition: number; createdAt: Date }[],
): ShowItem[] {
  return [
    ...cats.map((c) => ({ type: "category" as const, ...c })),
    ...slides.map((s) => ({ type: "slide" as const, ...s })),
  ]
    .sort(
      (a, b) =>
        a.galaPosition - b.galaPosition || a.createdAt.getTime() - b.createdAt.getTime(),
    )
    .map(({ type, id }) => ({ type, id }));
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
  }));
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    image: c.thumbnailId ? imageUrl(c.thumbnailId) : null,
    background: lite ? c.backgroundThumb : c.background,
    presenter: c.presenter,
    revealStyle: c.revealStyle,
    hideVotes: c.hideVotes,
    liveVote: c.liveVote,
    notes: withNotes ? c.notes : "",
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
    })
    .from(photos)
    .where(folderId ? eq(photos.folderId, folderId) : undefined)
    .orderBy(folderId ? asc(photos.takenAt) : sql`random()`)
    .limit(40);
  return rows.map((p) => (lite ? imageUrl(p.thumbId) : photoFullUrl(p)));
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
  const [s, cats, extra, counts, [voters], wall] = await Promise.all([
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
  ]);

  const order = galaOrder(cats, extra);
  const byId = new Map(cats.map((c) => [c.id, c]));
  const inGala = order
    .filter((item) => item.type === "category")
    .map((item) => byId.get(item.id))
    .filter((c): c is CategoryRow => Boolean(c && c.nominees.length > 0));
  const showCats = inGala.map((c) =>
    toShowCategory(c, counts.tally, counts.reasons, { withResults, withNotes, lite }),
  );

  const slides: ShowSlide[] = await Promise.all(
    extra.map(async (x) => ({
      id: x.id,
      kind: x.kind,
      title: x.title,
      body: x.body,
      // Sin resultados, el premio especial también va tapado hasta su momento.
      image: x.imageId && (withResults || x.kind !== "award") ? imageUrl(x.imageId) : null,
      winnerName: withResults ? x.winnerName : "",
      photos: x.kind === "photos" ? await slidePhotos(x.folderId, lite) : [],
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
  };
}

/** Esqueleto de la gala (sin fotos ni votos) para saber el orden de diapositivas. */
async function galaSkeleton(): Promise<{ slides: Slide[]; categoryIds: string[] }> {
  const db = await getDb();
  const [cats, nomineeCounts, extra, [players]] = await Promise.all([
    db
      .select({
        id: categories.id,
        hideVotes: categories.hideVotes,
        liveVote: categories.liveVote,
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
  const slides = buildSlides({
    categories: showCats,
    slides: showSlides,
    order: galaOrder(cats, extra),
    porraPlayers: players?.n ?? 0,
  });
  return { slides, categoryIds: cats.map((c) => c.id) };
}

/**
 * Lo que pregunta cada móvil durante la gala en directo, cada dos segundos.
 * `since`: última reacción ya vista; null al cargar la página (solo se
 * quiere saber por dónde van, no las reacciones antiguas).
 */
export async function getGalaPoll(user: SessionUser, since: number | null): Promise<GalaPoll> {
  const db = await getDb();
  const s = await getSettings();
  const isAdmin = user.role === "admin";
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
    liveVote: null,
  };
  if (!s.galaLive && !isAdmin) return poll;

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
      .select({ id: galaSlides.id, winnerName: galaSlides.winnerName, imageId: galaSlides.imageId })
      .from(galaSlides)
      .where(inArray(galaSlides.id, awardIds));
    for (const row of rows) {
      poll.awards[row.id] = {
        winnerName: row.winnerName,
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

/** Datos del panel de la gala: orden, categorías y diapositivas propias. */
export async function getGalaEditor() {
  const [cats, extra, folders] = await Promise.all([
    loadCategoriesWithNominees(),
    loadGalaSlides(),
    (await getDb())
      .select({ id: albumFolders.id, name: albumFolders.name })
      .from(albumFolders)
      .orderBy(asc(albumFolders.name)),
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
    };
  });
  return { items, folders };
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

export type EditionSummary = {
  eventName: string;
  voterCount: number;
  categories: {
    title: string;
    winners: { name: string; image: string | null; votes: number }[];
    totalVotes: number;
    hideVotes: boolean;
  }[];
  awards: { title: string; winnerName: string; image: string | null }[];
  porraWinner: string | null;
};

const IMAGE_URL = /^\/api\/images\/([0-9a-f-]{36})$/;

/** Foto fija de los resultados actuales, para guardarla como edición pasada. */
export async function buildEditionSnapshot(): Promise<{
  summary: EditionSummary;
  imageIds: string[];
}> {
  const data = await getPresentationData({ withResults: true });
  const imageIds = new Set<string>();
  const keep = (url: string | null) => {
    const match = url ? IMAGE_URL.exec(url) : null;
    if (match) imageIds.add(match[1]);
    return match ? url : null;
  };
  const best = data.porra[0]?.points ?? 0;
  const summary: EditionSummary = {
    eventName: data.eventName,
    voterCount: data.voterCount,
    categories: data.categories.map((c) => ({
      title: c.title,
      winners: winnersOf(c).map((w) => ({ name: w.name, image: keep(w.image), votes: w.votes })),
      totalVotes: c.totalVotes,
      hideVotes: c.hideVotes,
    })),
    awards: data.slides
      .filter((x) => x.kind === "award")
      .map((x) => ({ title: x.title, winnerName: x.winnerName, image: keep(x.image) })),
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

/** ¿Hay ediciones pasadas? (para enseñar «Ganadores» en el menú). */
export const hasEditions = cache(async () => {
  const db = await getDb();
  const [row] = await db.select({ id: editions.id }).from(editions).limit(1);
  return Boolean(row);
});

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

/* ───────────── Álbum ───────────── */

export async function getAlbum(): Promise<{
  photos: AlbumPhoto[];
  folders: AlbumFolder[];
  people: AlbumPerson[];
}> {
  const db = await getDb();
  const [rows, folders, people] = await Promise.all([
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
  ]);

  return {
    photos: rows.map(({ blobPath, imageId, ...r }) => ({
      ...r,
      // Grande en Blob (producción) o en la base (desarrollo).
      full: photoFullUrl({ id: r.id, blobPath, imageId }),
      takenAt: r.takenAt.toISOString(),
    })),
    folders,
    people,
  };
}
