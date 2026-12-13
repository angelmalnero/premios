import "server-only";
import { del, get, put } from "@vercel/blob";
import { count, gte, sql, sum } from "drizzle-orm";
import { type Database, getDb, schema } from "./db";
import {
  ALBUM_BYTES,
  type AlbumQuota,
  formatBytes,
  MAX_PHOTOS,
  MAX_PHOTOS_PER_MONTH,
} from "./types";

// Fotos grandes del álbum en Vercel Blob (almacén privado "premios-fotos").
// La clave BLOB_READ_WRITE_TOKEN solo está en Vercel; en desarrollo, sin
// ella, las fotos se guardan en la base local.

/**
 * Se deja de subir 10 MB antes del GB: margen para las subidas que estén a
 * medias en ese momento, y así nunca se pasa del plan gratis.
 */
const SPACE_LIMIT = ALBUM_BYTES - 10_000_000;
const MONTH_MS = 30 * 86_400_000;

export function hasBlobStore() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export async function putAlbumFile(data: ArrayBuffer, contentType: string) {
  const extension = contentType === "image/webp" ? "webp" : "jpg";
  const blob = await put(`album/foto.${extension}`, data, {
    access: "private",
    addRandomSuffix: true,
    contentType,
    // Una foto nunca cambia: que la caché de Vercel la guarde un año.
    cacheControlMaxAge: 31_536_000,
  });
  return blob.pathname;
}

/** Un trozo de canción de la gala (privado, como las fotos). */
export async function putSongPart(data: ArrayBuffer) {
  const blob = await put("musica/trozo.bin", data, {
    access: "private",
    addRandomSuffix: true,
    contentType: "application/octet-stream",
    cacheControlMaxAge: 31_536_000,
  });
  return blob.pathname;
}

export function readAlbumFile(pathname: string, ifNoneMatch?: string) {
  return get(pathname, { access: "private", ifNoneMatch });
}

/** Borrar en Blob es gratis; si falla, solo queda espacio ocupado. */
export async function deleteAlbumFiles(pathnames: string[]) {
  if (!pathnames.length || !hasBlobStore()) return;
  try {
    await del(pathnames);
  } catch (error) {
    console.error("No se pudo borrar del almacén de fotos", error);
  }
}

/**
 * Cuánto ocupa el álbum y si se puede subir. Dentro de una transacción hay
 * que pasarla: en desarrollo la base tiene una sola conexión.
 */
export async function getAlbumQuota(
  executor?: Pick<Database, "select">,
): Promise<AlbumQuota> {
  const db = executor ?? (await getDb());
  const { photos, songs } = schema;
  const since = new Date(Date.now() - MONTH_MS);

  const [[totals], [month], [music]] = await Promise.all([
    db
      .select({
        n: count(),
        bytes: sum(photos.bytes).mapWith(Number),
      })
      .from(photos),
    db
      .select({
        n: count(),
        oldest: sql<string | null>`min(${photos.createdAt})`,
      })
      .from(photos)
      .where(gte(photos.createdAt, since)),
    // Las canciones ocupan del mismo GB; cada trozo gasta una subida.
    db
      .select({
        bytes: sum(songs.bytes).mapWith(Number),
        monthParts: sql<number>`coalesce(sum(${songs.partCount}) filter (where ${songs.createdAt} >= ${since.toISOString()}), 0)`.mapWith(Number),
      })
      .from(songs),
  ]);

  const total = totals?.n ?? 0;
  const songBytes = music?.bytes ?? 0;
  const bytes = (totals?.bytes ?? 0) + songBytes;
  const monthCount = (month?.n ?? 0) + (music?.monthParts ?? 0);

  const monthLeft = Math.max(0, MAX_PHOTOS_PER_MONTH - monthCount);
  const blocked =
    bytes >= SPACE_LIMIT ? "space" : total >= MAX_PHOTOS ? "count" : monthLeft <= 0 ? "month" : null;

  let monthlyUntil: string | null = null;
  if (blocked === "month" && month?.oldest) {
    monthlyUntil = new Date(new Date(month.oldest).getTime() + MONTH_MS).toISOString();
  }

  return { usedBytes: bytes, songBytes, count: total, monthLeft, blocked, monthlyUntil };
}

/** ¿Cabe una foto de este tamaño? */
export function fitsInAlbum(quota: AlbumQuota, size: number) {
  return quota.blocked === null && quota.usedBytes + size <= SPACE_LIMIT;
}

export function quotaMessage(quota: AlbumQuota) {
  if (quota.blocked === "month") {
    return `Este mes ya se han subido ${MAX_PHOTOS_PER_MONTH} fotos, el máximo del plan gratis. Se podrán subir más en unos días.`;
  }
  if (quota.blocked === "count") {
    return `El álbum ha llegado al máximo de ${MAX_PHOTOS.toLocaleString("es-ES")} fotos. Borra alguna para subir otras.`;
  }
  return `El álbum está lleno: ya ocupa ${formatBytes(quota.usedBytes)} de ${formatBytes(ALBUM_BYTES)}. Borra alguna foto para subir otras.`;
}
