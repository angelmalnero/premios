"use client";

import { CLONE_SPEED, type CharacterVoice } from "./characters";
import { decodeClip } from "./sound";

// Frases dichas con la voz de una persona. Cada una se pide una vez.
const clips = new Map<string, Promise<AudioBuffer>>();

export function loadClip(voice: CharacterVoice, text: string): Promise<AudioBuffer> {
  const speed = Math.min(CLONE_SPEED[1], Math.max(CLONE_SPEED[0], voice.rate));
  const key = `${voice.clone}|${speed}|${text}`;
  let clip = clips.get(key);
  if (!clip) {
    clip = (async () => {
      const response = await fetch(`/api/voices/${voice.clone}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, speed }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "No se pudo crear la frase.");
      }
      return decodeClip(await response.arrayBuffer());
    })();
    clips.set(key, clip);
    // Si falla, la próxima vez se vuelve a pedir.
    clip.catch(() => clips.delete(key));
  }
  return clip;
}

/* ───────────── Audios de muestra ───────────── */

/** Segundos que se aprovechan: con más, la voz no mejora. */
export const MAX_SAMPLE_SECONDS = 120;
export const MIN_SAMPLE_SECONDS = 10;
const GAP = 0.3;

/** Lee un audio (o el sonido de un vídeo) y lo deja en mono. */
export async function readSample(file: Blob): Promise<Float32Array> {
  if (file.size > 60 * 1024 * 1024) throw new Error("Pesa demasiado. Usa un trozo más corto.");
  const audio = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(await file.arrayBuffer()).catch(() => {
    throw new Error("Este navegador no puede leer ese audio. Prueba con MP3 o M4A.");
  });
  const mono = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c);
    for (let i = 0; i < data.length; i++) mono[i] += data[i] / audio.numberOfChannels;
  }
  return mono;
}

export const sampleSeconds = (sample: Float32Array) => sample.length / 24000;

/** Une los audios en un solo WAV que quepa en una petición (unos 4 MB). */
export function joinSamples(samples: Float32Array[]): File {
  const gap = Math.round(GAP * 24000);
  const total = samples.reduce((n, s) => n + s.length + gap, 0);
  const all = new Float32Array(Math.min(total, MAX_SAMPLE_SECONDS * 24000));
  let at = 0;
  for (const s of samples) {
    if (at >= all.length) break;
    all.set(s.subarray(0, all.length - at), at);
    at += s.length + gap;
  }
  // Hasta 85 s caben a 24 kHz; más largo, a 16 kHz (media de cada 3 muestras a 2).
  const long = all.length > 85 * 24000;
  const rate = long ? 16000 : 24000;
  const length = long ? Math.floor((all.length / 3) * 2) : all.length;
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const word = (offset: number, text: string) => [...text].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  word(0, "RIFF");
  view.setUint32(4, 36 + length * 2, true);
  word(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, "data");
  view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const from = long ? i * 1.5 : i;
    const j = Math.floor(from);
    const v = long ? (all[j] + (all[j + 1] ?? all[j])) / 2 : all[j];
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true);
  }
  return new File([view.buffer as ArrayBuffer], "voz.wav", { type: "audio/wav" });
}
