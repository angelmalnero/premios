import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const { capsuleNotes, galaSlides } = schema;

/** Predicción para la cápsula del tiempo: se abre en la gala del año que viene. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });
  if (user.role === "admin") return Response.json({ error: "El admin no escribe en la cápsula." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text) return Response.json({ error: "Escribe tu predicción." }, { status: 400 });
  if (text.length > 200) return Response.json({ error: "Como mucho 200 letras." }, { status: 400 });

  // Solo con la cápsula en pantalla.
  const s = await getSettings();
  const id = s.galaKey.startsWith("slide:") ? s.galaKey.slice(6) : "";
  const db = await getDb();
  const [slide] = id
    ? await db.select({ kind: galaSlides.kind }).from(galaSlides).where(eq(galaSlides.id, id)).limit(1)
    : [];
  if (!s.galaLive || slide?.kind !== "capsule") {
    return Response.json({ error: "La cápsula ya está cerrada." }, { status: 409 });
  }

  await db.transaction(async (tx) => {
    const updated = await tx
      .update(capsuleNotes)
      .set({ text })
      .where(and(eq(capsuleNotes.userId, user.id), eq(capsuleNotes.state, "sealed")))
      .returning({ id: capsuleNotes.id });
    if (!updated.length) await tx.insert(capsuleNotes).values({ userId: user.id, text });
  });
  return Response.json({ ok: true });
}
