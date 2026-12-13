import { and, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const { galaBets, nominees } = schema;
const UUID = /^[0-9a-f-]{36}$/;

/** Apuesta desde el móvil: quién crees que gana el premio que está en pantalla. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });
  if (user.role === "admin") return Response.json({ error: "El admin no apuesta." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { categoryId?: unknown; nomineeId?: unknown } | null;
  const categoryId = typeof body?.categoryId === "string" ? body.categoryId : "";
  const nomineeId = typeof body?.nomineeId === "string" ? body.nomineeId : "";
  if (!UUID.test(categoryId) || !UUID.test(nomineeId)) {
    return Response.json({ error: "Apuesta no válida." }, { status: 400 });
  }

  // Solo mientras los nominados de ese premio están en pantalla, antes del sobre.
  const s = await getSettings();
  const open =
    s.galaLive &&
    (s.galaKey === `cat:${categoryId}` ||
      s.galaKey === `vote:${categoryId}` ||
      (s.galaKey === `nom:${categoryId}` && s.galaStep === 0));
  if (!open) return Response.json({ error: "Ya no se puede apostar en este premio." }, { status: 409 });

  const db = await getDb();
  const [nominee] = await db
    .select({ id: nominees.id })
    .from(nominees)
    .where(and(eq(nominees.id, nomineeId), eq(nominees.categoryId, categoryId)))
    .limit(1);
  if (!nominee) return Response.json({ error: "Ese nominado no está en este premio." }, { status: 400 });

  await db
    .insert(galaBets)
    .values({ categoryId, userId: user.id, nomineeId })
    .onConflictDoUpdate({ target: [galaBets.categoryId, galaBets.userId], set: { nomineeId } });
  return Response.json({ ok: true });
}
