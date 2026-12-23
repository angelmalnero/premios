import { count } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { MAX_CLONES } from "@/lib/characters";
import { getDb, schema } from "@/lib/db";
import { cloneVoice, removeVoice, VoiceError } from "@/lib/voice-ai";

export const maxDuration = 60;

const { voiceClones } = schema;
// Vercel no deja pasar peticiones de más de 4,5 MB.
const MAX_BYTES = 4.3 * 1024 * 1024;

const fail = (error: string, status: number) => Response.json({ error }, { status });

/** Crea la voz de una persona a partir de sus audios (ya unidos en un WAV). */
export async function POST(request: Request) {
  if ((await getCurrentUser())?.role !== "admin") return fail("Solo el admin puede crear voces.", 403);
  const form = await request.formData().catch(() => null);
  const name = String(form?.get("name") ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  const sample = form?.get("sample");
  if (!name) return fail("Escribe de quién es la voz.", 400);
  if (form?.get("consent") !== "yes") return fail("Hace falta el permiso de esa persona.", 400);
  if (!(sample instanceof File) || sample.size === 0) return fail("No llegó ningún audio.", 400);
  if (sample.size > MAX_BYTES) return fail("Los audios pesan demasiado.", 413);

  const db = await getDb();
  const [total] = await db.select({ n: count() }).from(voiceClones);
  if ((total?.n ?? 0) >= MAX_CLONES) return fail(`Puede haber hasta ${MAX_CLONES} voces. Borra alguna antes.`, 409);

  let providerId: string | null = null;
  try {
    providerId = await cloneVoice(name, sample);
    const [row] = await db.insert(voiceClones).values({ name, providerId }).returning({ id: voiceClones.id });
    return Response.json({ id: row.id }, { status: 201 });
  } catch (e) {
    if (e instanceof VoiceError) return fail(e.message, 502);
    // Creada allí pero no guardada aquí: que no se quede perdida.
    if (providerId) await removeVoice(providerId).catch(() => {});
    throw e;
  }
}
