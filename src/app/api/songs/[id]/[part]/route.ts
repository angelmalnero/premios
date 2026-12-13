import { and, eq } from "drizzle-orm";
import { putSongPart, readAlbumFile, deleteAlbumFiles, hasBlobStore } from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { SONG_PART_BYTES } from "@/lib/types";

const { songParts, songs } = schema;

// Un trozo de canción nunca cambia.
const CACHE = "private, max-age=31536000, immutable";

type Params = { params: Promise<{ id: string; part: string }> };

async function target({ params }: Params) {
  const { id, part } = await params;
  const idx = Number(part);
  if (!isUuid(id) || !Number.isInteger(idx) || idx < 0 || idx > 100) return null;
  return { id, idx };
}

/** Descarga un trozo de una canción de la gala. */
export async function GET(request: Request, context: Params) {
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  const where = await target(context);
  if (!where) return new Response("No encontrada", { status: 404 });

  const db = await getDb();
  const [row] = await db
    .select({ blobPath: songParts.blobPath, data: songParts.data })
    .from(songParts)
    .where(and(eq(songParts.songId, where.id), eq(songParts.idx, where.idx)))
    .limit(1);
  if (!row) return new Response("No encontrada", { status: 404 });

  if (!row.blobPath) {
    // Desarrollo: el trozo está en la base.
    return new Response(row.data ? new Uint8Array(row.data) : null, {
      headers: { "Content-Type": "application/octet-stream", "Cache-Control": CACHE },
    });
  }

  const result = await readAlbumFile(row.blobPath, request.headers.get("if-none-match") ?? undefined);
  if (!result) return new Response("No encontrada", { status: 404 });
  if (result.statusCode === 304) {
    return new Response(null, {
      status: 304,
      headers: { ETag: result.blob.etag, "Cache-Control": CACHE },
    });
  }
  return new Response(result.stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(result.blob.size),
      ETag: result.blob.etag,
      "Cache-Control": CACHE,
    },
  });
}

/** Sube un trozo de una canción. Solo el admin, y solo si está a medias. */
export async function PUT(request: Request, context: Params) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") {
    return Response.json({ error: "Solo el admin sube música." }, { status: 403 });
  }
  const where = await target(context);
  if (!where) return Response.json({ error: "Esa canción no existe." }, { status: 404 });

  const db = await getDb();
  const [song] = await db
    .select({ ready: songs.ready, parts: songs.partCount, bytes: songs.bytes })
    .from(songs)
    .where(eq(songs.id, where.id))
    .limit(1);
  if (!song || song.ready || where.idx >= song.parts) {
    return Response.json({ error: "Esa canción no está esperando trozos." }, { status: 409 });
  }

  const data = await request.arrayBuffer();
  const expected =
    where.idx < song.parts - 1 ? SONG_PART_BYTES : song.bytes - SONG_PART_BYTES * (song.parts - 1);
  if (data.byteLength !== expected) {
    return Response.json({ error: "El trozo no llegó entero. Vuelve a intentarlo." }, { status: 400 });
  }

  let blobPath: string | null = null;
  if (hasBlobStore()) {
    try {
      blobPath = await putSongPart(data);
    } catch (error) {
      console.error("No se pudo subir el trozo de canción", error);
      return Response.json({ error: "No se pudo guardar. Inténtalo en un rato." }, { status: 502 });
    }
  }

  const [old] = await db
    .select({ path: songParts.blobPath })
    .from(songParts)
    .where(and(eq(songParts.songId, where.id), eq(songParts.idx, where.idx)))
    .limit(1);
  await db
    .insert(songParts)
    .values({
      songId: where.id,
      idx: where.idx,
      blobPath,
      data: blobPath ? null : new Uint8Array(data),
      bytes: data.byteLength,
    })
    .onConflictDoUpdate({
      target: [songParts.songId, songParts.idx],
      set: { blobPath, data: blobPath ? null : new Uint8Array(data), bytes: data.byteLength },
    });
  if (old?.path) await deleteAlbumFiles([old.path]);

  return Response.json({ ok: true });
}
