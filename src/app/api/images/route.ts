import { getCurrentUser } from "@/lib/auth";
import { getDb, schema } from "@/lib/db";

const ALLOWED = new Set([
  "image/webp",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/avif",
]);
const MAX_BYTES = 3 * 1024 * 1024;

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") {
    return Response.json(
      { error: "Solo el admin puede subir fotos." },
      { status: 403 },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "No llegó ninguna foto." }, { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return Response.json(
      { error: "Formato no admitido. Usa JPG, PNG o WebP." },
      { status: 415 },
    );
  }
  if (file.size > MAX_BYTES) {
    return Response.json(
      { error: "La foto pesa más de 3 MB." },
      { status: 413 },
    );
  }

  const db = await getDb();
  const [image] = await db
    .insert(schema.images)
    .values({
      mime: file.type,
      data: new Uint8Array(await file.arrayBuffer()),
    })
    .returning({ id: schema.images.id });

  return Response.json({ id: image.id }, { status: 201 });
}
