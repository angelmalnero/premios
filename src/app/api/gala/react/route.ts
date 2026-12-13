import { and, eq, gt, lt, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { REACTIONS } from "@/lib/types";

const { galaMoments, galaReactions } = schema;

/** Una reacción desde el móvil durante la gala en directo. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });

  const settings = await getSettings();
  if (!settings.galaLive) {
    return Response.json({ error: "La gala no está en directo." }, { status: 409 });
  }

  const body = (await request.json().catch(() => null)) as { emoji?: unknown } | null;
  const emoji = typeof body?.emoji === "string" ? body.emoji : "";
  if (!(REACTIONS as readonly string[]).includes(emoji)) {
    return Response.json({ error: "Esa reacción no existe." }, { status: 400 });
  }

  const db = await getDb();
  // Como mucho una reacción cada medio segundo por persona.
  const [recent] = await db
    .select({ id: galaReactions.id })
    .from(galaReactions)
    .where(
      and(
        eq(galaReactions.userId, user.id),
        gt(galaReactions.createdAt, sql`now() - interval '500 milliseconds'`),
      ),
    )
    .limit(1);
  if (recent) return Response.json({ error: "Más despacio." }, { status: 429 });

  await db.insert(galaReactions).values({ userId: user.id, emoji });
  // Para el recuerdo: cuántas reacciones tuvo cada diapositiva.
  await db
    .insert(galaMoments)
    .values({ galaKey: settings.galaKey, emoji, n: 1 })
    .onConflictDoUpdate({
      target: [galaMoments.galaKey, galaMoments.emoji],
      set: { n: sql`${galaMoments.n} + 1` },
    });

  // De vez en cuando se limpian las de días anteriores.
  if (Math.random() < 0.02) {
    await db
      .delete(galaReactions)
      .where(lt(galaReactions.createdAt, sql`now() - interval '1 day'`));
  }

  return Response.json({ ok: true });
}
