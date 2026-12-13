import "server-only";
import { inArray } from "drizzle-orm";
import { deleteAlbumFiles } from "./album-storage";
import { getDb, schema } from "./db";

const { songParts, songs } = schema;

/** Borra canciones y los archivos de sus trozos en el almacén. */
export async function removeSongs(ids: string[]) {
  if (!ids.length) return;
  const db = await getDb();
  const rows = await db
    .select({ path: songParts.blobPath })
    .from(songParts)
    .where(inArray(songParts.songId, ids));
  await db.delete(songs).where(inArray(songs.id, ids));
  await deleteAlbumFiles(rows.map((r) => r.path).filter((p): p is string => Boolean(p)));
}
