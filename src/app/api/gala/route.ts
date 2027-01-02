import { eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getGalaPoll } from "@/lib/data";
import { getDb, schema } from "@/lib/db";

const NO_STORE = { "Cache-Control": "no-store" };

/** Cada móvil pregunta aquí dónde va la gala y qué se puede enseñar ya. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const read = (name: string) => {
    const raw = params.get(name);
    const n = raw === null ? null : Number(raw);
    return n !== null && Number.isFinite(n) ? Math.max(0, Math.trunc(n)) : null;
  };
  const poll = await getGalaPoll(user, read("since"), read("m"), params.get("mando") === "1");
  return Response.json(poll, { headers: NO_STORE });
}

/** El admin mueve la gala: diapositiva (key) y paso dentro de ella. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user?.isAdmin) {
    return Response.json({ error: "Solo el admin lleva la gala." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as { key?: unknown; step?: unknown } | null;
  const key = typeof body?.key === "string" ? body.key : "";
  const step = typeof body?.step === "number" ? Math.trunc(body.step) : -1;
  if (!/^[a-z]+(:[0-9a-f-]{36})?$/.test(key) || step < 0 || step > 60) {
    return Response.json({ error: "Diapositiva no válida." }, { status: 400 });
  }

  const db = await getDb();
  const [row] = await db
    .update(schema.settings)
    .set({
      galaKey: key,
      galaStep: step,
      galaVersion: sql`${schema.settings.galaVersion} + 1`,
      // El reloj del quiz empieza cuando la pregunta sale en pantalla.
      galaMovedAt: sql`case when ${schema.settings.galaKey} = ${key} and ${schema.settings.galaStep} = ${step} then ${schema.settings.galaMovedAt} else now() end`,
    })
    .where(eq(schema.settings.id, 1))
    .returning({ version: schema.settings.galaVersion });

  return Response.json({ version: row?.version ?? 0 }, { headers: NO_STORE });
}
