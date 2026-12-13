import "server-only";
import { asc, count, desc, eq, sql } from "drizzle-orm";
import { cache } from "react";
import { getDb, schema } from "./db";
import {
  type AlbumFolder,
  type AlbumPerson,
  type AlbumPhoto,
  type CategoryCardView,
  imageUrl,
  type NomineeView,
  type ShowData,
} from "./types";

const { albumFolders, categories, nominees, photos, settings, users, votes } =
  schema;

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

export function isVotingClosed(s: { closesAt: Date | null }) {
  return s.closesAt !== null && s.closesAt.getTime() <= Date.now();
}

/** La votación tiene fecha de apertura y todavía no ha llegado. */
export function isVotingNotOpen(s: { opensAt: Date | null }) {
  return s.opensAt !== null && s.opensAt.getTime() > Date.now();
}

export async function countVoters() {
  const db = await getDb();
  const [row] = await db
    .select({ n: count() })
    .from(users)
    .where(eq(users.role, "user"));
  return row?.n ?? 0;
}

async function loadCategoriesWithNominees() {
  const db = await getDb();
  const [cats, noms] = await Promise.all([
    db
      .select()
      .from(categories)
      .orderBy(asc(categories.position), asc(categories.createdAt)),
    db
      .select({
        id: nominees.id,
        categoryId: nominees.categoryId,
        name: nominees.name,
        achievement: nominees.achievement,
        imageId: nominees.imageId,
      })
      .from(nominees)
      .orderBy(asc(nominees.position)),
  ]);

  const byCategory = new Map<string, NomineeView[]>();
  for (const n of noms) {
    const list = byCategory.get(n.categoryId) ?? [];
    list.push({
      id: n.id,
      name: n.name,
      achievement: n.achievement,
      imageId: n.imageId,
    });
    byCategory.set(n.categoryId, list);
  }

  return cats.map((c) => ({
    id: c.id,
    title: c.title,
    description: c.description,
    thumbnailId: c.thumbnailId,
    nominees: byCategory.get(c.id) ?? [],
  }));
}

export async function getVotingOverview(
  userId: string,
): Promise<CategoryCardView[]> {
  const db = await getDb();
  const [cats, myVotes] = await Promise.all([
    loadCategoriesWithNominees(),
    db
      .select({ categoryId: votes.categoryId, nomineeId: votes.nomineeId })
      .from(votes)
      .where(eq(votes.userId, userId)),
  ]);
  const voteMap = new Map(myVotes.map((v) => [v.categoryId, v.nomineeId]));
  return cats.map((c) => ({ ...c, votedNomineeId: voteMap.get(c.id) ?? null }));
}

export async function getCategoryForVoting(categoryId: string, userId: string) {
  if (!isUuid(categoryId)) return null;
  const all = await getVotingOverview(userId);
  const index = all.findIndex((c) => c.id === categoryId);
  if (index === -1) return null;

  // Siguiente categoría sin votar (o la siguiente en orden) para encadenar.
  const after = [...all.slice(index + 1), ...all.slice(0, index)];
  const next = after.find((c) => !c.votedNomineeId) ?? null;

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
  const db = await getDb();
  const [cat] = await db
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId))
    .limit(1);
  if (!cat) return null;

  const [noms, [voteRow]] = await Promise.all([
    db
      .select({
        id: nominees.id,
        name: nominees.name,
        achievement: nominees.achievement,
        imageId: nominees.imageId,
      })
      .from(nominees)
      .where(eq(nominees.categoryId, categoryId))
      .orderBy(asc(nominees.position)),
    db
      .select({ n: count() })
      .from(votes)
      .where(eq(votes.categoryId, categoryId)),
  ]);

  return {
    id: cat.id,
    title: cat.title,
    description: cat.description,
    thumbnailId: cat.thumbnailId,
    nominees: noms,
    voteCount: voteRow?.n ?? 0,
  };
}

export async function getAdminOverview() {
  const db = await getDb();
  const [cats, votesByCategory, votesByUser, people] = await Promise.all([
    loadCategoriesWithNominees(),
    db
      .select({ categoryId: votes.categoryId, n: count() })
      .from(votes)
      .groupBy(votes.categoryId),
    db
      .select({ userId: votes.userId, n: count() })
      .from(votes)
      .groupBy(votes.userId),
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
  ]);

  const catVotes = new Map(votesByCategory.map((r) => [r.categoryId, r.n]));
  const userVotes = new Map(votesByUser.map((r) => [r.userId, r.n]));

  return {
    categories: cats.map((c) => ({
      id: c.id,
      title: c.title,
      thumbnailId: c.thumbnailId,
      nomineeCount: c.nominees.length,
      voteCount: catVotes.get(c.id) ?? 0,
    })),
    people: people.map((p) => ({
      id: p.id,
      username: p.username,
      displayName: p.displayName,
      votesCast: userVotes.get(p.id) ?? 0,
    })),
  };
}

export async function getPresentationData(): Promise<ShowData> {
  const db = await getDb();
  const [s, cats, tallies, [voters], wall] = await Promise.all([
    getSettings(),
    loadCategoriesWithNominees(),
    db
      .select({ nomineeId: votes.nomineeId, n: count() })
      .from(votes)
      .groupBy(votes.nomineeId),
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

  const tally = new Map(tallies.map((t) => [t.nomineeId, t.n]));

  return {
    eventName: s.eventName,
    voterCount: voters?.n ?? 0,
    photos: wall.map((p) => imageUrl(p.id)),
    categories: cats
      .filter((c) => c.nominees.length > 0)
      .map((c) => {
        const withVotes = c.nominees.map((n) => ({
          id: n.id,
          name: n.name,
          achievement: n.achievement,
          image: n.imageId ? imageUrl(n.imageId) : null,
          votes: tally.get(n.id) ?? 0,
        }));
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          image: c.thumbnailId ? imageUrl(c.thumbnailId) : null,
          nominees: withVotes,
          totalVotes: withVotes.reduce((sum, n) => sum + n.votes, 0),
        };
      }),
  };
}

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
      full: blobPath || !imageId ? `/api/album/${r.id}` : imageUrl(imageId),
      takenAt: r.takenAt.toISOString(),
    })),
    folders,
    people,
  };
}
