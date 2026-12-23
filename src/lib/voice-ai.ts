import "server-only";

// Voces de personas de verdad, hechas con ElevenLabs a partir de sus audios.
// Cada frase se genera una vez y se guarda: repetirla no gasta saldo.

const API = process.env.ELEVENLABS_BASE_URL ?? "https://api.elevenlabs.io";
export const VOICE_MODEL = "eleven_multilingual_v2";

export function voicesReady() {
  return Boolean(process.env.ELEVENLABS_API_KEY);
}

/** Un fallo que se puede enseñar tal cual a quien lo ha pedido. */
export class VoiceError extends Error {}

async function call(path: string, init: RequestInit) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new VoiceError("Falta la clave de ElevenLabs en Vercel.");
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      ...init,
      headers: { ...init.headers, "xi-api-key": key },
      signal: AbortSignal.timeout(50_000),
    });
  } catch (e) {
    console.error("ElevenLabs no responde:", e instanceof Error ? e.name : "");
    throw new VoiceError("El servicio de voces no responde. Prueba otra vez en un momento.");
  }
  if (response.ok) return response;
  const body = await response.text().catch(() => "");
  console.error("ElevenLabs:", response.status, body.slice(0, 400));
  if (/quota|credit/i.test(body)) throw new VoiceError("Se ha acabado el saldo de ElevenLabs de este mes.");
  if (/voice_limit|maximum.{0,20}voices/i.test(body)) {
    throw new VoiceError("Tu cuenta de ElevenLabs ya no admite más voces. Borra alguna.");
  }
  if (/instant_voice_cloning|subscription|upgrade/i.test(body) || response.status === 402) {
    throw new VoiceError("Tu plan de ElevenLabs no permite crear voces de personas. Hace falta el plan Starter.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new VoiceError("ElevenLabs no acepta la clave, o la clave no tiene permiso para esto.");
  }
  if (response.status === 404) throw new VoiceError("Esa voz ya no está en ElevenLabs. Bórrala y créala otra vez.");
  if (response.status === 429) throw new VoiceError("Demasiadas frases a la vez. Espera un momento.");
  throw new VoiceError("El servicio de voces ha fallado. Prueba otra vez.");
}

/** Crea la voz y devuelve su id en ElevenLabs. */
export async function cloneVoice(name: string, sample: File): Promise<string> {
  const form = new FormData();
  form.append("name", name);
  form.append("files", sample, "voz.wav");
  const response = await call("/v1/voices/add", { method: "POST", body: form });
  const { voice_id: id, requires_verification: verify } = (await response.json()) as {
    voice_id?: string;
    requires_verification?: boolean;
  };
  if (!id) throw new VoiceError("El servicio de voces ha fallado. Prueba otra vez.");
  if (verify) {
    await removeVoice(id).catch(() => {});
    throw new VoiceError("ElevenLabs pide verificar esta voz y no deja usarla. Prueba con otros audios.");
  }
  return id;
}

export async function removeVoice(providerId: string) {
  await call(`/v1/voices/${encodeURIComponent(providerId)}`, { method: "DELETE" });
}

/** Dice una frase con esa voz. Devuelve un MP3. */
export async function sayWith(providerId: string, text: string, speed: number) {
  const response = await call(`/v1/text-to-speech/${encodeURIComponent(providerId)}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: VOICE_MODEL,
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0, use_speaker_boost: true, speed },
    }),
  });
  return new Uint8Array(await response.arrayBuffer());
}
