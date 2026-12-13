"use server";

import { eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { deleteAlbumFiles } from "@/lib/album-storage";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import type { ActionResult } from "@/lib/types";

const { images, photoPeople, photos, users } = schema;

const EXPIRED = {
  ok: false as const,
  error: "Tu sesión ha caducado. Vuelve a entrar.",
};

/** Borra una foto del álbum. Solo quien la subió o el admin. */
export async function deletePhoto(photoId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId)) return { ok: false, error: "Esa foto ya no está." };

  const db = await getDb();
  const [photo] = await db
    .select({
      blobPath: photos.blobPath,
      imageId: photos.imageId,
      thumbId: photos.thumbId,
      userId: photos.userId,
    })
    .from(photos)
    .where(eq(photos.id, photoId))
    .limit(1);
  if (!photo) return { ok: false, error: "Esa foto ya no está." };
  if (user.role !== "admin" && photo.userId !== user.id) {
    return {
      ok: false,
      error: "Solo quien subió la foto o el admin pueden borrarla.",
    };
  }

  // Al borrar la miniatura, la foto se borra en cascada. Luego, el archivo
  // grande del almacén (borrar allí es gratis).
  const ids = [photo.thumbId, photo.imageId].filter((v): v is string => !!v);
  await db.delete(images).where(inArray(images.id, ids));
  if (photo.blobPath) await deleteAlbumFiles([photo.blobPath]);

  revalidatePath("/album");
  return { ok: true };
}

/** Cambia quién sale en una foto. Cualquiera del grupo puede etiquetar. */
export async function setPhotoPeople(
  photoId: string,
  userIds: string[],
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId)) return { ok: false, error: "Esa foto ya no está." };

  const ids = [...new Set(userIds.filter(isUuid))].slice(0, 40);
  const db = await getDb();

  const done = await db.transaction(async (tx) => {
    const [photo] = await tx
      .select({ id: photos.id })
      .from(photos)
      .where(eq(photos.id, photoId))
      .limit(1);
    if (!photo) return false;

    await tx.delete(photoPeople).where(eq(photoPeople.photoId, photoId));
    if (ids.length) {
      const valid = await tx
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, ids));
      if (valid.length) {
        await tx
          .insert(photoPeople)
          .values(valid.map((v) => ({ photoId, userId: v.id })));
      }
    }
    return true;
  });

  if (!done) return { ok: false, error: "Esa foto ya no está." };
  revalidatePath("/album");
  return { ok: true };
}
