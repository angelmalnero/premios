import { asc, desc, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  deleteAlbumFiles,
  getAlbumQuota,
  hasBlobStore,
  putAlbumFile,
  fitsInAlbum,
  quotaMessage,
} from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const { albumFolders, galaPresence, images, photoPeople, photos, users } = schema;

const ALLOWED = new Set(["image/webp", "image/jpeg"]);
const MAX_FULL = 1024 * 1024;
const MAX_THUMB = 200 * 1024;

class QuotaError extends Error {}

function fail(error: string, status: number) {
  return Response.json({ error }, { status });
}

function size(value: FormDataEntryValue | null) {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= 10_000 ? n : null;
}

/** Lista ligera del álbum para elegir fotos (fondo de la gala, Foto del año). */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return fail("Tu sesión ha caducado. Vuelve a entrar.", 401);

  const db = await getDb();
  const [rows, folders, tags] = await Promise.all([
    db
      .select({
        id: photos.id,
        thumbId: photos.thumbId,
        folderId: photos.folderId,
        // Reacciones: para sugerir las más queridas (por ejemplo en «Foto del año»).
        loves: sql<number>`(select count(*) from photo_reactions r where r.photo_id = ${photos.id})`.mapWith(Number),
      })
      .from(photos)
      .orderBy(desc(photos.takenAt)),
    db
      .select({ id: albumFolders.id, name: albumFolders.name })
      .from(albumFolders)
      .orderBy(asc(albumFolders.name)),
    // Quién sale en cada foto, para buscar las de un nominado.
    db
      .select({ photoId: photoPeople.photoId, userId: photoPeople.userId, name: users.displayName })
      .from(photoPeople)
      .innerJoin(users, eq(users.id, photoPeople.userId)),
  ]);
  const tagged = new Map<string, string[]>();
  const people = new Map<string, { id: string; name: string; count: number }>();
  for (const t of tags) {
    tagged.set(t.photoId, [...(tagged.get(t.photoId) ?? []), t.userId]);
    const person = people.get(t.userId) ?? { id: t.userId, name: t.name, count: 0 };
    person.count += 1;
    people.set(t.userId, person);
  }
  return Response.json(
    {
      photos: rows.map((r) => ({ ...r, people: tagged.get(r.id) ?? [] })),
      folders,
      people: [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "es")),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

/**
 * Sube una foto al álbum. El navegador ya la manda reducida: la grande va a
 * Vercel Blob y la miniatura a la base de datos.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Tu sesión ha caducado. Vuelve a entrar.", 401);

  const useBlob = hasBlobStore();
  if (!useBlob && process.env.VERCEL) {
    return fail("Falta conectar el almacén de fotos en Vercel.", 503);
  }

  const form = await request.formData().catch(() => null);
  const full = form?.get("full");
  const thumb = form?.get("thumb");
  if (!form || !(full instanceof File) || !(thumb instanceof File)) {
    return fail("No llegó ninguna foto.", 400);
  }
  if (!ALLOWED.has(full.type) || !ALLOWED.has(thumb.type)) {
    return fail("Formato no admitido. Usa JPG, PNG o WebP.", 415);
  }
  if (full.size > MAX_FULL || thumb.size > MAX_THUMB) {
    return fail("La foto pesa demasiado.", 413);
  }

  const width = size(form.get("width"));
  const height = size(form.get("height"));
  if (!width || !height) return fail("La foto no tiene un tamaño válido.", 400);

  // Fecha en que se hizo la foto; si no es creíble, la de hoy.
  let takenAt = new Date(String(form.get("takenAt") ?? ""));
  const now = Date.now();
  if (
    Number.isNaN(takenAt.getTime()) ||
    takenAt.getFullYear() < 1990 ||
    takenAt.getTime() > now + 86_400_000
  ) {
    takenAt = new Date(now);
  }

  const folder = String(form.get("folder") ?? "");
  const folderId = isUuid(folder) ? folder : null;

  // Primer filtro rápido, antes de gastar una subida en Blob.
  const quota = await getAlbumQuota();
  if (!fitsInAlbum(quota, full.size)) return fail(quotaMessage(quota), 507);

  const [fullData, thumbData] = await Promise.all([
    full.arrayBuffer(),
    thumb.arrayBuffer(),
  ]);

  let blobPath: string | null = null;
  if (useBlob) {
    try {
      blobPath = await putAlbumFile(fullData, full.type);
    } catch (error) {
      console.error("No se pudo subir al almacén de fotos", error);
      return fail("No se pudo guardar la foto. Inténtalo en un rato.", 502);
    }
  }

  const db = await getDb();
  try {
    const id = await db.transaction(async (tx) => {
      // Una subida cada vez para que el tope no se pase por subidas a la par.
      await tx.execute(sql`select pg_advisory_xact_lock(727275)`);
      const again = await getAlbumQuota(tx);
      if (!fitsInAlbum(again, fullData.byteLength)) throw new QuotaError(quotaMessage(again));

      const [small] = await tx
        .insert(images)
        .values({ mime: thumb.type, data: new Uint8Array(thumbData) })
        .returning({ id: images.id });

      // La carpeta puede haberse borrado mientras se subía: entonces, sin carpeta.
      const [inFolder] = folderId
        ? await tx
            .select({ id: albumFolders.id })
            .from(albumFolders)
            .where(eq(albumFolders.id, folderId))
            .limit(1)
        : [];

      let imageId: string | null = null;
      if (!blobPath) {
        const [big] = await tx
          .insert(images)
          .values({ mime: full.type, data: new Uint8Array(fullData) })
          .returning({ id: images.id });
        imageId = big.id;
      }

      const [photo] = await tx
        .insert(photos)
        .values({
          blobPath,
          imageId,
          thumbId: small.id,
          userId: user.id,
          width,
          height,
          bytes: fullData.byteLength,
          folderId: inFolder?.id ?? null,
          takenAt,
        })
        .returning({ id: photos.id });

      // Selfie de la alfombra roja: sale en la pantalla grande de la gala.
      if (form.get("selfie") === "1") {
        await tx
          .insert(galaPresence)
          .values({ userId: user.id, selfieId: photo.id, selfieAt: new Date() })
          .onConflictDoUpdate({
            target: galaPresence.userId,
            set: { selfieId: photo.id, selfieAt: sql`now()` },
          });
      }

      return photo.id;
    });

    revalidatePath("/album");
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    if (blobPath) await deleteAlbumFiles([blobPath]);
    if (error instanceof QuotaError) return fail(error.message, 507);
    throw error;
  }
}
