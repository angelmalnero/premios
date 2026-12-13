"use client";

// Ritmo de una canción, calculado en el navegador: cuántos golpes por minuto
// tiene y cuándo cae el primero. Sirve para cortar el tráiler a tiempo.

export type Beat = { bpm: number; offset: number };

const cache = new Map<string, Promise<Beat | null>>();

/** Golpes por minuto y desfase del primer golpe; null si no se puede leer. */
export function detectBeat(url: string): Promise<Beat | null> {
  let pending = cache.get(url);
  if (!pending) {
    pending = analyse(url).catch(() => null);
    cache.set(url, pending);
  }
  return pending;
}

const RATE = 22050;
const HOP = 256;

async function analyse(url: string): Promise<Beat | null> {
  const bytes = await (await fetch(url)).arrayBuffer();
  const Offline = window.OfflineAudioContext;
  if (!Offline) return null;
  const buffer = await new Offline(1, RATE, RATE).decodeAudioData(bytes);
  // Basta con el primer minuto y medio.
  return beatFromSamples(buffer.getChannelData(0).subarray(0, Math.min(buffer.length, buffer.sampleRate * 90)), buffer.sampleRate);
}

/** El cálculo en sí, con las muestras ya leídas (mono). */
export function beatFromSamples(samples: Float32Array, sampleRate: number): Beat | null {
  const fps = sampleRate / HOP;
  const frames = Math.floor(samples.length / HOP);
  if (frames < fps * 8) return null;

  // Energía por trozo y cuánto sube de un trozo al siguiente (los golpes).
  const onset = new Float32Array(frames);
  let previous = 0;
  for (let f = 0; f < frames; f++) {
    let energy = 0;
    for (let i = f * HOP; i < (f + 1) * HOP; i++) energy += samples[i] * samples[i];
    energy = Math.sqrt(energy / HOP);
    onset[f] = Math.max(0, energy - previous);
    previous = energy;
  }

  const at = (x: number) => {
    const i = Math.floor(x);
    if (i + 1 >= frames) return 0;
    const t = x - i;
    return onset[i] * (1 - t) + onset[i + 1] * t;
  };

  // El tempo que mejor encaja consigo mismo (entre 75 y 165 golpes por minuto).
  const fit = (bpm: number) => {
    const lag = (60 * fps) / bpm;
    let score = 0;
    for (let f = 0; f + 2 * lag < frames; f += 1) score += onset[f] * (at(f + lag) + 0.5 * at(f + 2 * lag));
    return score;
  };
  let best = { bpm: 0, score: -1 };
  for (let bpm = 75; bpm <= 165; bpm += 0.25) {
    const score = fit(bpm);
    if (score > best.score) best = { bpm, score };
  }
  if (best.score <= 0) return null;
  // Afinado con un peine: los golpes de toda la canción tienen que caer en
  // su sitio, así que un tempo un poco desviado se nota y se descarta.
  const comb = (bpm: number) => {
    const lag = (60 * fps) / bpm;
    let top = { frame: 0, score: -1 };
    for (let p = 0; p < lag; p += 0.25) {
      let score = 0;
      for (let x = p; x < frames; x += lag) score += at(x);
      if (score > top.score) top = { frame: p, score };
    }
    return top;
  };
  const coarse = best.bpm;
  let chosen = { bpm: coarse, ...comb(coarse) };
  for (let bpm = coarse - 0.4; bpm <= coarse + 0.4; bpm += 0.02) {
    const c = comb(bpm);
    if (c.score > chosen.score) chosen = { bpm, ...c };
  }
  return { bpm: Math.round(chosen.bpm * 100) / 100, offset: chosen.frame / fps };
}
