import { and, count, eq, lt, sql } from "drizzle-orm";
import {
  fitsInAlbum,
  getAlbumQuota,
  hasBlobStore,
  quotaMessage,
} from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";
import { removeSongs } from "@/lib/song-files";
import {
  formatBytes,
  MAX_SONG_BYTES,
  MAX_SONGS,
  SONG_PART_BYTES,
  SONG_TYPES,
} from "@/lib/types";

const { songs } = schema;

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

/**
 * Empieza a subir una canción: aparta su sitio y dice en cuántos trozos
 * mandarla. Los trozos van a /api/songs/{id}/{n}.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return fail("Solo el admin sube música.", 403);
  if (!hasBlobStore() && process.env.VERCEL) {
    return fail("Falta conectar el almacén de fotos en Vercel.", 503);
  }

  const body = (await request.json().catch(() => null)) as {
    title?: unknown;
    mime?: unknown;
    bytes?: unknown;
  } | null;
  const title = typeof body?.title === "string" ? body.title.replace(/\s+/g, " ").trim().slice(0, 80) : "";
  const mime = typeof body?.mime === "string" ? body.mime : "";
  const bytes = typeof body?.bytes === "number" ? Math.trunc(body.bytes) : 0;

  if (!title) return fail("Ponle nombre a la canción.", 400);
  if (!(SONG_TYPES as readonly string[]).includes(mime)) {
    return fail("Formato no admitido. Usa MP3, M4A, OGG o WAV.", 415);
  }
  if (bytes <= 0) return fail("El archivo está vacío.", 400);
  if (bytes > MAX_SONG_BYTES) {
    return fail(
      `Pesa ${formatBytes(bytes)} y el máximo es ${formatBytes(MAX_SONG_BYTES)}. Usa un MP3 más corto o de menos calidad.`,
      413,
    );
  }

  const db = await getDb();

  // Subidas que se quedaron a medias hace más de una hora: fuera.
  const stale = await db
    .select({ id: songs.id })
    .from(songs)
    .where(and(eq(songs.ready, false), lt(songs.createdAt, sql`now() - interval '1 hour'`)));
  await removeSongs(stale.map((x) => x.id));

  const quota = await getAlbumQuota();
  if (!fitsInAlbum(quota, bytes)) return fail(quotaMessage(quota), 507);
  if (quota.monthLeft < Math.ceil(bytes / SONG_PART_BYTES)) {
    return fail("Este mes ya no quedan subidas en el plan gratis de Vercel.", 507);
  }
  const [total] = await db.select({ n: count() }).from(songs);
  if ((total?.n ?? 0) >= MAX_SONGS) {
    return fail(`Ya hay ${MAX_SONGS} canciones, el máximo. Borra alguna.`, 409);
  }

  const parts = Math.ceil(bytes / SONG_PART_BYTES);
  const [song] = await db
    .insert(songs)
    .values({ title, mime, bytes, partCount: parts })
    .returning({ id: songs.id });

  return Response.json({ id: song.id, parts, partBytes: SONG_PART_BYTES }, { status: 201 });
}
