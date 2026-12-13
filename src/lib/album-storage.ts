import "server-only";
import { del, get, put } from "@vercel/blob";
import { count, gte, sql, sum } from "drizzle-orm";
import { type Database, getDb, schema } from "./db";
import { type AlbumQuota, MAX_PHOTOS, MAX_PHOTOS_PER_MONTH } from "./types";

// Fotos grandes del álbum en Vercel Blob (almacén privado "premios-fotos").
// La clave BLOB_READ_WRITE_TOKEN solo está en Vercel; en desarrollo, sin
// ella, las fotos se guardan en la base local.

/** Espacio que se deja usar del 1 GB gratis, con margen. */
const MAX_BLOB_BYTES = 950 * 1024 * 1024;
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
 * Cuántas fotos se pueden subir ahora mismo, y por qué tope. Dentro de una
 * transacción hay que pasarla: en desarrollo la base tiene una sola conexión.
 */
export async function getAlbumQuota(
  executor?: Pick<Database, "select">,
): Promise<AlbumQuota> {
  const db = executor ?? (await getDb());
  const { photos } = schema;
  const since = new Date(Date.now() - MONTH_MS);

  const [[totals], [month]] = await Promise.all([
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
  ]);

  const total = totals?.n ?? 0;
  const bytes = totals?.bytes ?? 0;
  const monthCount = month?.n ?? 0;

  const byTotal = bytes >= MAX_BLOB_BYTES ? 0 : MAX_PHOTOS - total;
  const byMonth = MAX_PHOTOS_PER_MONTH - monthCount;
  const left = Math.max(0, Math.min(byTotal, byMonth));

  let monthlyUntil: string | null = null;
  if (byMonth <= 0 && byTotal > 0 && month?.oldest) {
    monthlyUntil = new Date(new Date(month.oldest).getTime() + MONTH_MS).toISOString();
  }

  return { left, count: total, monthlyUntil };
}

export function quotaMessage(quota: AlbumQuota) {
  if (quota.monthlyUntil) {
    return `Este mes ya se han subido ${MAX_PHOTOS_PER_MONTH} fotos, el máximo del plan gratis. Se podrán subir más en unos días.`;
  }
  return `El álbum está lleno: caben ${MAX_PHOTOS.toLocaleString("es-ES")} fotos. Borra alguna para subir otras.`;
}
