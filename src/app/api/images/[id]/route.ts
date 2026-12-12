import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  // Las fotos son de gente del grupo: solo para quien tiene cuenta.
  const user = await getCurrentUser();
  if (!user) return new Response("No autorizado", { status: 401 });
  if (!isUuid(id)) return new Response("No encontrada", { status: 404 });

  const db = await getDb();
  const [image] = await db
    .select({ mime: schema.images.mime, data: schema.images.data })
    .from(schema.images)
    .where(eq(schema.images.id, id))
    .limit(1);

  if (!image) return new Response("No encontrada", { status: 404 });

  return new Response(new Uint8Array(image.data), {
    headers: {
      "Content-Type": image.mime,
      // Cada id es inmutable: si cambia la foto, cambia el id.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
