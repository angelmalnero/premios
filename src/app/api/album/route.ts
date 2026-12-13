import { inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  deleteAlbumFiles,
  getAlbumQuota,
  hasBlobStore,
  putAlbumFile,
  quotaMessage,
} from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const { images, photoPeople, photos, users } = schema;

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

  const people = String(form.get("people") ?? "")
    .split(",")
    .filter(isUuid)
    .slice(0, 40);

  // Primer filtro rápido, antes de gastar una subida en Blob.
  const quota = await getAlbumQuota();
  if (quota.left <= 0) return fail(quotaMessage(quota), 507);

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
      if (again.left <= 0) throw new QuotaError(quotaMessage(again));

      const [small] = await tx
        .insert(images)
        .values({ mime: thumb.type, data: new Uint8Array(thumbData) })
        .returning({ id: images.id });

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
          takenAt,
        })
        .returning({ id: photos.id });

      if (people.length) {
        const valid = await tx
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.id, people));
        if (valid.length) {
          await tx
            .insert(photoPeople)
            .values(valid.map((v) => ({ photoId: photo.id, userId: v.id })));
        }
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
