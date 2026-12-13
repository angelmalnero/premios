import { eq } from "drizzle-orm";
import { readAlbumFile } from "@/lib/album-storage";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

// Una foto nunca cambia: el navegador la guarda y no la vuelve a pedir.
const CACHE = "private, max-age=31536000, immutable";

/** Foto grande del álbum, leída del almacén privado. Solo con sesión. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!isUuid(id)) return new Response("No encontrada", { status: 404 });

  const db = await getDb();
  const [photo] = await db
    .select({ blobPath: schema.photos.blobPath, imageId: schema.photos.imageId })
    .from(schema.photos)
    .where(eq(schema.photos.id, id))
    .limit(1);
  // Desarrollo: la foto grande está en la base de datos.
  if (photo && !photo.blobPath && photo.imageId) {
    return Response.redirect(new URL(`/api/images/${photo.imageId}`, request.url), 307);
  }
  if (!photo?.blobPath) return new Response("No encontrada", { status: 404 });

  const result = await readAlbumFile(
    photo.blobPath,
    request.headers.get("if-none-match") ?? undefined,
  );
  if (!result) return new Response("No encontrada", { status: 404 });

  if (result.statusCode === 304) {
    return new Response(null, {
      status: 304,
      headers: { ETag: result.blob.etag, "Cache-Control": CACHE },
    });
  }

  return new Response(result.stream, {
    headers: {
      "Content-Type": result.blob.contentType,
      "Content-Length": String(result.blob.size),
      ETag: result.blob.etag,
      "Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
