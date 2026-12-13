"use server";

import { count, eq, sql, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { FIXED_NAME } from "@/lib/design-fields";
import { removeSongs } from "@/lib/song-files";
import type { ActionResult } from "@/lib/types";

const { galaDesigns, galaSlides, songParts, songs } = schema;

const NOT_ADMIN = { ok: false as const, error: "Solo el admin puede hacer esto." };
const NO_SONG = { ok: false as const, error: "Esa canción ya no está." };

async function isAdmin() {
  return (await getCurrentUser())?.role === "admin";
}

/** Cierra la subida: comprueba que han llegado todos los trozos. */
export async function finishSong(songId: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(songId)) return NO_SONG;

  const db = await getDb();
  const [song] = await db
    .select({ parts: songs.partCount, bytes: songs.bytes })
    .from(songs)
    .where(eq(songs.id, songId))
    .limit(1);
  if (!song) return NO_SONG;

  const [got] = await db
    .select({ n: count(), bytes: sum(songParts.bytes).mapWith(Number) })
    .from(songParts)
    .where(eq(songParts.songId, songId));
  if ((got?.n ?? 0) !== song.parts || (got?.bytes ?? 0) !== song.bytes) {
    return { ok: false, error: "Faltan trozos de la canción. Vuelve a subirla." };
  }

  await db.update(songs).set({ ready: true }).where(eq(songs.id, songId));
  revalidatePath("/creacion/gala");
  return { ok: true };
}

/** Borra una canción. Donde sonaba, deja de sonar. */
export async function deleteSong(songId: string): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(songId)) return NO_SONG;
  const db = await getDb();
  const [used] = await db
    .select({ title: galaSlides.title })
    .from(galaSlides)
    .where(sql`${songId}::uuid = any(${galaSlides.mediaIds})`)
    .limit(1);
  if (used) {
    return { ok: false, error: `Sale en la diapositiva «${used.title}». Quítalo de ahí antes de borrarlo.` };
  }
  const [inDesign] = await db
    .select({ key: galaDesigns.key })
    .from(galaDesigns)
    .where(sql`${songId}::uuid = any(${galaDesigns.mediaIds})`)
    .limit(1);
  if (inDesign) {
    return { ok: false, error: `Sale en ${FIXED_NAME[inDesign.key]} de la gala. Quítalo de ahí antes de borrarlo.` };
  }
  await removeSongs([songId]);
  revalidatePath("/", "layout");
  return { ok: true };
}
