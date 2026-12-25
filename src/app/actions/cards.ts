"use server";

import { and, count, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import {
  CARD_LIMITS as L,
  CARD_PHOTO,
  CARD_RARITIES,
  CARD_STYLES,
  CARD_TONES,
  MAX_CARDS,
  MAX_COST,
} from "@/lib/cards";
import { galaMode, getSettings, isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

const { cards, images, photos } = schema;

const EXPIRED = { ok: false as const, error: "Tu sesión ha caducado. Vuelve a entrar." };
const GONE = { ok: false as const, error: "Esa carta ya no existe." };

const keysOf = <T extends object>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const text = (max: number) => z.string().trim().max(max);

const specSchema = z.object({
  style: z.enum(keysOf(CARD_STYLES)),
  tone: z.enum(keysOf(CARD_TONES)),
  rarity: z.enum(keysOf(CARD_RARITIES)),
  name: text(L.name).min(1, "Ponle un nombre a la carta."),
  kind: text(L.kind),
  cost: z.number().int().min(0).max(MAX_COST),
  power: text(L.power),
  guard: text(L.guard),
  moves: z.array(z.object({ name: text(L.moveName), text: text(L.moveText), damage: text(L.damage) })).max(2),
  quote: text(L.quote),
  set: text(L.set),
  crop: z.object({ zoom: z.number().min(1).max(4), x: z.number().min(0).max(1), y: z.number().min(0).max(1) }),
  award: text(L.award),
  origin: z.string().max(300),
  manga: z.boolean(),
});
const cardSchema = z.object({
  spec: specSchema,
  src: z.string().regex(CARD_PHOTO).nullable(),
  /** Es de un ganador de este año: hasta que se abra la gala, en secreto. */
  current: z.boolean(),
});

async function photoOf(src: string | null) {
  const match = src ? CARD_PHOTO.exec(src) : null;
  if (!match) return { photoId: null, imageId: null };
  const [, kind, id] = match;
  const db = await getDb();
  const [found] =
    kind === "album"
      ? await db.select({ id: photos.id }).from(photos).where(eq(photos.id, id)).limit(1)
      : await db.select({ id: images.id }).from(images).where(eq(images.id, id)).limit(1);
  if (!found) return null;
  return { photoId: kind === "album" ? id : null, imageId: kind === "images" ? id : null };
}

/** Guarda cartas nuevas (una, o las de todos los ganadores de golpe). */
export async function createCards(input: unknown): Promise<ActionResult<{ ids: string[] }>> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  const parsed = z.array(cardSchema).min(1).max(60).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la carta." };

  const secret = galaMode(await getSettings()) !== "open";
  const rows: (typeof cards.$inferInsert)[] = [];
  for (const { spec, src, current } of parsed.data) {
    const photo = await photoOf(src);
    if (!photo) return { ok: false, error: `La foto de ${spec.name} ya no está. Elige otra.` };
    rows.push({
      userId: user.id,
      // La edición manga es solo de los ganadores.
      spec: { ...spec, manga: spec.manga && spec.award !== "" },
      ...photo,
      held: current && secret,
    });
  }

  const db = await getDb();
  const ids = await db.transaction(async (tx) => {
    // De una en una, para que el tope no se pase guardando a la par.
    await tx.execute(sql`select pg_advisory_xact_lock(727290)`);
    const [{ n }] = await tx.select({ n: count() }).from(cards).where(eq(cards.userId, user.id));
    if (n + rows.length > MAX_CARDS) return null;
    return (await tx.insert(cards).values(rows).returning({ id: cards.id })).map((r) => r.id);
  });
  if (!ids) return { ok: false, error: `Puedes guardar hasta ${MAX_CARDS} cartas. Borra alguna antes.` };
  revalidatePath("/cartas");
  return { ok: true, ids };
}

async function canTouch(id: string) {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(id)) return GONE;
  const db = await getDb();
  const [card] = await db.select({ userId: cards.userId }).from(cards).where(eq(cards.id, id)).limit(1);
  if (!card) return GONE;
  if (user.role !== "admin" && card.userId !== user.id) {
    return { ok: false as const, error: "Solo quien hizo la carta o el admin pueden cambiarla." };
  }
  return { ok: true as const };
}

export async function updateCard(id: string, input: unknown): Promise<ActionResult> {
  const allowed = await canTouch(id);
  if (!allowed.ok) return allowed;
  const parsed = cardSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revisa la carta." };
  const { spec, src } = parsed.data;
  const photo = await photoOf(src);
  if (!photo) return { ok: false, error: "Esa foto ya no está. Elige otra." };
  const db = await getDb();
  await db
    .update(cards)
    .set({ spec: { ...spec, manga: spec.manga && spec.award !== "" }, ...photo })
    .where(eq(cards.id, id));
  revalidatePath("/cartas");
  return { ok: true };
}

/**
 * Borra de golpe las cartas que se vieron al confirmar, y solo esas: si
 * alguien crea otra mientras tanto, se queda. Las ajenas, solo el admin.
 */
export async function deleteCards(input: unknown): Promise<ActionResult<{ count: number }>> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  const ids = z.array(z.string().uuid()).min(1).max(5000).safeParse(input);
  if (!ids.success) return { ok: false, error: "No hay cartas que borrar." };
  const db = await getDb();
  const chosen = inArray(cards.id, ids.data);
  const gone = await db
    .delete(cards)
    .where(user.role === "admin" ? chosen : and(chosen, eq(cards.userId, user.id)))
    .returning({ id: cards.id });
  revalidatePath("/cartas");
  return { ok: true, count: gone.length };
}

export async function deleteCard(id: string): Promise<ActionResult> {
  const allowed = await canTouch(id);
  if (!allowed.ok) return allowed;
  const db = await getDb();
  await db.delete(cards).where(eq(cards.id, id));
  revalidatePath("/cartas");
  return { ok: true };
}
