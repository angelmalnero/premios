import { and, eq, gt, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const { galaMessages } = schema;
const MESSAGE_MAX = 80;

/** Mensaje al muro de la gala: sale flotando en la pantalla grande. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });
  const s = await getSettings();
  if (!s.galaLive) return Response.json({ error: "La gala no está en directo." }, { status: 409 });

  const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.replace(/\s+/g, " ").trim() : "";
  if (!text) return Response.json({ error: "Escribe algo." }, { status: 400 });
  if (text.length > MESSAGE_MAX) {
    return Response.json({ error: `Como mucho ${MESSAGE_MAX} letras.` }, { status: 400 });
  }

  const db = await getDb();
  // Uno cada 8 segundos por persona, para que el muro no se llene de golpe.
  const [recent] = await db
    .select({ id: galaMessages.id })
    .from(galaMessages)
    .where(and(eq(galaMessages.userId, user.id), gt(galaMessages.createdAt, sql`now() - interval '8 seconds'`)))
    .limit(1);
  if (recent) return Response.json({ error: "Espera unos segundos para mandar otro." }, { status: 429 });

  await db.insert(galaMessages).values({ userId: user.id, text });
  return Response.json({ ok: true });
}
