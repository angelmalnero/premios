"use server";

import { and, count, eq, sql, sum } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { FIXED_NAME } from "@/lib/design-fields";
import { removeSongs } from "@/lib/song-files";
import type { ActionResult } from "@/lib/types";

const { galaDesigns, galaSlides, settings, songParts, songs } = schema;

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

const percent = z.number().int().min(0).max(100);

/** Volumen propio de una canción y el segundo en que empieza a sonar. */
export async function setSongOptions(
  songId: string,
  options: { volume: number; startAt: number },
): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  if (!isUuid(songId)) return NO_SONG;
  const parsed = z.object({ volume: percent, startAt: z.number().int().min(0).max(900) }).safeParse(options);
  if (!parsed.success) return { ok: false, error: "Ese volumen no es válido." };
  const db = await getDb();
  await db.update(songs).set(parsed.data).where(and(eq(songs.id, songId), eq(songs.kind, "song")));
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Volumen general de la música y de los efectos, y cuánto dura el fundido. */
export async function setSoundMix(mix: { music: number; sfx: number; fade: number }): Promise<ActionResult> {
  if (!(await isAdmin())) return NOT_ADMIN;
  const parsed = z.object({ music: percent, sfx: percent, fade: z.number().int().min(0).max(6000) }).safeParse(mix);
  if (!parsed.success) return { ok: false, error: "Ese volumen no es válido." };
  const db = await getDb();
  await db
    .update(settings)
    .set({ musicVolume: parsed.data.music, sfxVolume: parsed.data.sfx, musicFade: parsed.data.fade })
    .where(eq(settings.id, 1));
  revalidatePath("/", "layout");
  return { ok: true };
}
