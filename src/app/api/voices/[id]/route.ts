import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { CLONE_SPEED } from "@/lib/characters";
import { isUuid } from "@/lib/data";
import { getDb, schema } from "@/lib/db";
import { removeVoice, sayWith, VOICE_MODEL, VoiceError } from "@/lib/voice-ai";

export const maxDuration = 60;

const { voiceClones, voiceClips } = schema;
const MAX_TEXT = 1000;
/** Frases guardadas; las más antiguas se van. */
const MAX_CLIPS = 400;

const fail = (error: string, status: number) => Response.json({ error }, { status });
type Context = { params: Promise<{ id: string }> };

async function find(id: string) {
  if (!isUuid(id)) return null;
  const db = await getDb();
  const [row] = await db.select().from(voiceClones).where(eq(voiceClones.id, id)).limit(1);
  return row ?? null;
}

/**
 * Dice una frase con la voz. Solo el admin: cada frase nueva gasta saldo, y
 * las guardadas podrían chafar un ganador.
 */
export async function POST(request: Request, { params }: Context) {
  if ((await getCurrentUser())?.role !== "admin") return fail("Solo el admin puede hacer esto.", 403);
  const body = (await request.json().catch(() => null)) as { text?: unknown; speed?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const [min, max] = CLONE_SPEED;
  const asked = typeof body?.speed === "number" && Number.isFinite(body.speed) ? body.speed : 1;
  const speed = Math.round(Math.min(max, Math.max(min, asked)) * 100) / 100;
  if (!text) return fail("Falta la frase.", 400);
  if (text.length > MAX_TEXT) return fail("La frase es demasiado larga.", 400);
  const clone = await find((await params).id);
  if (!clone) return fail("Esa voz ya no existe.", 404);

  const db = await getDb();
  const key = createHash("sha256").update([clone.providerId, VOICE_MODEL, speed, text].join("\n")).digest("hex");
  const [saved] = await db.select({ data: voiceClips.data }).from(voiceClips).where(eq(voiceClips.key, key)).limit(1);
  let data = saved?.data;
  if (!data) {
    try {
      data = await sayWith(clone.providerId, text, speed);
    } catch (e) {
      if (e instanceof VoiceError) return fail(e.message, 502);
      throw e;
    }
    await db.insert(voiceClips).values({ key, cloneId: clone.id, data }).onConflictDoNothing();
    await db.execute(sql`
      delete from voice_clips where key in (
        select key from voice_clips order by created_at desc offset ${MAX_CLIPS}
      )
    `);
  }
  return new Response(new Uint8Array(data), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

/** Borra la voz aquí y en ElevenLabs, con todas sus frases. */
export async function DELETE(_request: Request, { params }: Context) {
  if ((await getCurrentUser())?.role !== "admin") return fail("Solo el admin puede hacer esto.", 403);
  const clone = await find((await params).id);
  if (!clone) return fail("Esa voz ya no existe.", 404);
  try {
    await removeVoice(clone.providerId);
  } catch (e) {
    if (!(e instanceof VoiceError)) throw e;
    // Si allí ya no está, se borra aquí igualmente.
    if (!e.message.startsWith("Esa voz ya no está")) return fail(e.message, 502);
  }
  const db = await getDb();
  await db.transaction(async (tx) => {
    await tx.execute(sql`update gala_characters set voice = voice - 'clone' where voice ->> 'clone' = ${clone.id}`);
    await tx.delete(voiceClones).where(eq(voiceClones.id, clone.id));
  });
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
}
