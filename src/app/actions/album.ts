"use server";

import { and, count, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { deleteAlbumFiles } from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { FIXED_NAME } from "@/lib/design-fields";
import {
  type ActionResult,
  FOLDER_NAME_MAX,
  MAX_FOLDERS,
  PHOTO_REACTIONS,
  type PhotoReaction,
} from "@/lib/types";

const { albumFolders, categories, galaDesigns, galaSlides, images, nominees, photoPeople, photoReactions, photos, users } = schema;

const EXPIRED = {
  ok: false as const,
  error: "Tu sesión ha caducado. Vuelve a entrar.",
};
const NO_PHOTO = { ok: false as const, error: "Esa foto ya no está." };
const NO_FOLDER = { ok: false as const, error: "Esa carpeta ya no existe." };

/** Borra una foto del álbum. Solo quien la subió o el admin. */
export async function deletePhoto(photoId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId)) return NO_PHOTO;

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
  if (!photo) return NO_PHOTO;
  if (user.role !== "admin" && photo.userId !== user.id) {
    return {
      ok: false,
      error: "Solo quien subió la foto o el admin pueden borrarla.",
    };
  }

  // Si está nominada (por ejemplo a «Foto del año»), borrarla quitaría el
  // nominado y sus votos: primero hay que quitarla de la categoría.
  const [nominated] = await db
    .select({ title: categories.title })
    .from(nominees)
    .innerJoin(categories, eq(categories.id, nominees.categoryId))
    .where(eq(nominees.photoId, photoId))
    .limit(1);
  if (nominated) {
    return {
      ok: false,
      error: `Esta foto está nominada en «${nominated.title}». Quítala de la categoría antes de borrarla.`,
    };
  }
  const [inSlide] = await db
    .select({ title: galaSlides.title })
    .from(galaSlides)
    .where(sql`${photoId}::uuid = any(${galaSlides.photoIds})`)
    .limit(1);
  if (inSlide) {
    return {
      ok: false,
      error: `Esta foto sale en la diapositiva «${inSlide.title}» de la gala. Quítala de ahí antes de borrarla.`,
    };
  }
  const [inDesign] = await db
    .select({ key: galaDesigns.key })
    .from(galaDesigns)
    .where(sql`${photoId}::uuid = any(${galaDesigns.photoIds})`)
    .limit(1);
  if (inDesign) {
    return {
      ok: false,
      error: `Esta foto sale en ${FIXED_NAME[inDesign.key]} de la gala. Quítala de ahí antes de borrarla.`,
    };
  }

  // Primero la foto y luego sus imágenes, menos las miniaturas que salen en
  // ediciones pasadas. Después, el archivo grande del almacén (borrar allí
  // es gratis).
  const ids = [photo.thumbId, photo.imageId].filter((v): v is string => !!v);
  await db.delete(photos).where(eq(photos.id, photoId));
  await db
    .delete(images)
    .where(
      and(
        inArray(images.id, ids),
        sql`not exists (select 1 from editions e where ${images.id} = any(e.image_ids))`,
      ),
    );
  if (photo.blobPath) await deleteAlbumFiles([photo.blobPath]);

  revalidatePath("/album");
  return { ok: true };
}

/** Mueve una foto a otra carpeta (o la deja sin carpeta). Cualquiera puede. */
export async function setPhotoFolder(
  photoId: string,
  folderId: string | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId)) return NO_PHOTO;
  if (folderId !== null && !isUuid(folderId)) return NO_FOLDER;

  const db = await getDb();
  if (folderId) {
    const [folder] = await db
      .select({ id: albumFolders.id })
      .from(albumFolders)
      .where(eq(albumFolders.id, folderId))
      .limit(1);
    if (!folder) return NO_FOLDER;
  }

  const updated = await db
    .update(photos)
    .set({ folderId })
    .where(eq(photos.id, photoId))
    .returning({ id: photos.id });
  if (!updated.length) return NO_PHOTO;

  revalidatePath("/album");
  return { ok: true };
}

/** Mueve varias fotos a una carpeta (o las saca de carpeta) de una vez. */
export async function movePhotos(photoIds: string[], folderId: string | null): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  const ids = [...new Set(photoIds)].filter(isUuid).slice(0, 500);
  if (!ids.length) return NO_PHOTO;
  if (folderId !== null && !isUuid(folderId)) return NO_FOLDER;

  const db = await getDb();
  if (folderId) {
    const [folder] = await db
      .select({ id: albumFolders.id })
      .from(albumFolders)
      .where(eq(albumFolders.id, folderId))
      .limit(1);
    if (!folder) return NO_FOLDER;
  }
  await db.update(photos).set({ folderId }).where(inArray(photos.id, ids));
  revalidatePath("/album");
  return { ok: true };
}

function cleanName(raw: string): ActionResult<{ name: string }> {
  const name = raw.replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: "Ponle nombre a la carpeta." };
  if (name.length > FOLDER_NAME_MAX) {
    return {
      ok: false,
      error: `El nombre puede tener hasta ${FOLDER_NAME_MAX} caracteres.`,
    };
  }
  return { ok: true, name };
}

async function findByName(name: string) {
  const db = await getDb();
  return db
    .select({ id: albumFolders.id })
    .from(albumFolders)
    .where(sql`lower(${albumFolders.name}) = lower(${name})`)
    .limit(1);
}

/**
 * Crea una carpeta. Si ya hay una con ese nombre, devuelve esa, para que
 * escribir un nombre que ya existe simplemente la elija.
 */
export async function createFolder(
  raw: string,
): Promise<ActionResult<{ id: string; name: string }>> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  const clean = cleanName(raw);
  if (!clean.ok) return clean;

  const [existing] = await findByName(clean.name);
  if (existing) return { ok: true, id: existing.id, name: clean.name };

  const db = await getDb();
  const [total] = await db.select({ n: count() }).from(albumFolders);
  if ((total?.n ?? 0) >= MAX_FOLDERS) {
    return {
      ok: false,
      error: `Ya hay ${MAX_FOLDERS} carpetas, el máximo. Borra alguna que sobre.`,
    };
  }

  try {
    const [folder] = await db
      .insert(albumFolders)
      .values({ name: clean.name, createdBy: user.id })
      .returning({ id: albumFolders.id, name: albumFolders.name });
    revalidatePath("/album");
    return { ok: true, ...folder };
  } catch {
    // Alguien la ha creado a la vez con el mismo nombre.
    const [again] = await findByName(clean.name);
    if (again) return { ok: true, id: again.id, name: clean.name };
    return { ok: false, error: "No se pudo crear la carpeta." };
  }
}

/** Quien creó la carpeta o el admin pueden renombrarla o borrarla. */
async function canManageFolder(folderId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(folderId)) return NO_FOLDER;
  const db = await getDb();
  const [folder] = await db
    .select({ createdBy: albumFolders.createdBy })
    .from(albumFolders)
    .where(eq(albumFolders.id, folderId))
    .limit(1);
  if (!folder) return NO_FOLDER;
  if (user.role !== "admin" && folder.createdBy !== user.id) {
    return {
      ok: false,
      error: "Solo quien creó la carpeta o el admin pueden cambiarla.",
    };
  }
  return { ok: true };
}

export async function renameFolder(
  folderId: string,
  raw: string,
): Promise<ActionResult> {
  const check = await canManageFolder(folderId);
  if (!check.ok) return check;
  const clean = cleanName(raw);
  if (!clean.ok) return clean;

  const [existing] = await findByName(clean.name);
  if (existing && existing.id !== folderId) {
    return { ok: false, error: "Ya hay una carpeta que se llama así." };
  }

  const db = await getDb();
  await db
    .update(albumFolders)
    .set({ name: clean.name })
    .where(eq(albumFolders.id, folderId));
  revalidatePath("/album");
  return { ok: true };
}

/** Borra una carpeta. Sus fotos no se borran: se quedan sin carpeta. */
export async function deleteFolder(folderId: string): Promise<ActionResult> {
  const check = await canManageFolder(folderId);
  if (!check.ok) return check;

  const db = await getDb();
  await db.delete(albumFolders).where(eq(albumFolders.id, folderId));
  revalidatePath("/album");
  return { ok: true };
}

async function photoExists(photoId: string) {
  const db = await getDb();
  const [photo] = await db.select({ id: photos.id }).from(photos).where(eq(photos.id, photoId)).limit(1);
  return Boolean(photo);
}

/** Reacciona a una foto (una reacción por persona); null la quita. */
export async function reactToPhoto(
  photoId: string,
  emoji: PhotoReaction | null,
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId) || !(await photoExists(photoId))) return NO_PHOTO;
  if (emoji !== null && !(PHOTO_REACTIONS as readonly string[]).includes(emoji)) {
    return { ok: false, error: "Esa reacción no existe." };
  }

  const db = await getDb();
  if (emoji === null) {
    await db
      .delete(photoReactions)
      .where(and(eq(photoReactions.photoId, photoId), eq(photoReactions.userId, user.id)));
  } else {
    await db
      .insert(photoReactions)
      .values({ photoId, userId: user.id, emoji })
      .onConflictDoUpdate({
        target: [photoReactions.photoId, photoReactions.userId],
        set: { emoji, createdAt: sql`now()` },
      });
  }
  revalidatePath("/album");
  return { ok: true };
}

/** Marca o desmarca que alguien sale en una foto. Cualquiera puede. */
export async function togglePhotoPerson(photoId: string, userId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return EXPIRED;
  if (!isUuid(photoId) || !(await photoExists(photoId))) return NO_PHOTO;
  if (!isUuid(userId)) return { ok: false, error: "Esa persona no existe." };

  const db = await getDb();
  const [person] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
  if (!person) return { ok: false, error: "Esa persona no existe." };

  const removed = await db
    .delete(photoPeople)
    .where(and(eq(photoPeople.photoId, photoId), eq(photoPeople.userId, userId)))
    .returning({ userId: photoPeople.userId });
  if (removed.length === 0) {
    const [tagged] = await db
      .select({ n: count() })
      .from(photoPeople)
      .where(eq(photoPeople.photoId, photoId));
    if ((tagged?.n ?? 0) >= 30) return { ok: false, error: "Ya hay 30 personas marcadas en esta foto." };
    await db.insert(photoPeople).values({ photoId, userId }).onConflictDoNothing();
  }
  revalidatePath("/album");
  return { ok: true };
}
