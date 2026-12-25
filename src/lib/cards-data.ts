import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import { CARD_PHOTO, type CardWinner, type SavedCard } from "./cards";
import { galaMode, getEditions, getPresentationData, getSettings } from "./data";
import { getDb, schema } from "./db";
import { winnersOf } from "./gala";
import { imageUrl } from "./types";

const { cards, photos, users } = schema;

type Viewer = { id: string; role: string };

/** Todas las cartas. Las de ganadores sin destapar, solo para el admin. */
export async function getCards(viewer: Viewer): Promise<SavedCard[]> {
  const db = await getDb();
  const open = galaMode(await getSettings()) === "open";
  // Con la gala abierta ya no hay secreto: se quedan a la vista para siempre.
  if (open) await db.update(cards).set({ held: false }).where(eq(cards.held, true));
  const isAdmin = viewer.role === "admin";
  const rows = await db
    .select({
      id: cards.id,
      spec: cards.spec,
      photoId: cards.photoId,
      imageId: cards.imageId,
      thumbId: photos.thumbId,
      userId: cards.userId,
      by: users.displayName,
      held: cards.held,
    })
    .from(cards)
    .leftJoin(photos, eq(photos.id, cards.photoId))
    .leftJoin(users, eq(users.id, cards.userId))
    .where(isAdmin ? sql`true` : eq(cards.held, false))
    .orderBy(desc(cards.createdAt));
  return rows.map((r) => ({
    id: r.id,
    spec: r.spec,
    src: r.photoId ? `/api/album/${r.photoId}` : r.imageId ? imageUrl(r.imageId) : null,
    thumb: r.thumbId ? imageUrl(r.thumbId) : null,
    mine: r.userId === viewer.id,
    by: r.by,
    held: r.held,
  }));
}

/** Ganadores de los que se puede hacer carta: los de este año, si ya se pueden ver, y los anteriores. */
export async function getCardWinners(viewer: Viewer): Promise<CardWinner[]> {
  const [settings, editions] = await Promise.all([getSettings(), getEditions()]);
  const list: CardWinner[] = [];
  const add = (key: string, name: string, award: string, event: string, image: string | null, current: boolean) => {
    if (name) list.push({ key, name, award, event, src: image && CARD_PHOTO.test(image) ? image : null, current });
  };
  if (viewer.role === "admin" || galaMode(settings) === "open") {
    const data = await getPresentationData({ withResults: true });
    for (const c of data.categories) {
      winnersOf(c).forEach((w, i) => add(`now-${c.id}-${i}`, w.name, c.title, settings.eventName, w.image, true));
    }
    for (const x of data.slides) {
      if (x.kind === "award") add(`now-${x.id}`, x.winnerName, x.title, settings.eventName, x.image, true);
    }
  }
  for (const e of editions) {
    e.data.categories.forEach((c, i) =>
      c.winners.forEach((w, j) => add(`${e.id}-c${i}-${j}`, w.name, c.title, e.name, w.image ?? null, false)),
    );
    e.data.awards.forEach((a, i) => add(`${e.id}-a${i}`, a.winnerName, a.title, e.name, a.image, false));
  }
  return list;
}
