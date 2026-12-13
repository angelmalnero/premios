import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { quizPoints } from "@/lib/gala";
import { getDb, schema } from "@/lib/db";

const { galaSlides, quizAnswers } = schema;
const UUID = /^[0-9a-f-]{36}$/;

/** Respuesta al quiz desde el móvil: una sola, y cuanto antes, más puntos. */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });
  if (user.role === "admin") return Response.json({ error: "El admin no juega." }, { status: 403 });

  const body = (await request.json().catch(() => null)) as { slideId?: unknown; answer?: unknown } | null;
  const slideId = typeof body?.slideId === "string" ? body.slideId : "";
  const answer = typeof body?.answer === "number" ? Math.trunc(body.answer) : -1;
  if (!UUID.test(slideId) || answer < 0 || answer > 3) {
    return Response.json({ error: "Respuesta no válida." }, { status: 400 });
  }

  const s = await getSettings();
  if (!s.galaLive || s.galaKey !== `slide:${slideId}` || s.galaStep !== 0) {
    return Response.json({ error: "Esta pregunta ya está cerrada." }, { status: 409 });
  }
  const db = await getDb();
  const [row] = await db.select({ quiz: galaSlides.quiz }).from(galaSlides).where(eq(galaSlides.id, slideId)).limit(1);
  const quiz = row?.quiz;
  if (!quiz || answer >= quiz.answers.length) return Response.json({ error: "Respuesta no válida." }, { status: 400 });

  const elapsed = s.galaMovedAt ? Date.now() - s.galaMovedAt.getTime() : 0;
  if (elapsed > quiz.seconds * 1000 + 1500) {
    return Response.json({ error: "¡Se acabó el tiempo!" }, { status: 409 });
  }
  const points = quizPoints(answer === quiz.correct, elapsed, quiz.seconds);
  const saved = await db
    .insert(quizAnswers)
    .values({ slideId, userId: user.id, answer, points })
    .onConflictDoNothing()
    .returning({ answer: quizAnswers.answer });
  if (!saved.length) return Response.json({ error: "Ya has respondido." }, { status: 409 });
  return Response.json({ ok: true });
}
