"use client";

// Voz de los personajes: la lee el propio navegador (gratis y sin servidor).
// Si no hay voz o está en silencio, la frase pasa al mismo ritmo sin sonar.
import { useSyncExternalStore } from "react";
import type { CharacterVoice } from "./characters";
import { babble, playClip } from "./sound";
import { loadClip } from "./voice-clips";

const EMPTY: SpeechSynthesisVoice[] = [];
let voices: SpeechSynthesisVoice[] = EMPTY;

function synth() {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

export const isSpanish = (v: SpeechSynthesisVoice) => /^es\b/i.test(v.lang.replace("_", "-"));

/** De más a menos parecida a Loquendo. Las «Natural» de Edge no valen: suenan a persona. */
const RETRO = [/loquendo/i, /\bjorge\b/i, /\bjuan\b/i, /\bdiego\b/i, /\bcarlos\b/i, /\bpablo\b/i];

/** Nombre de la voz del dispositivo que más recuerda a Loquendo, o "" si no hay ninguna. */
export function retroVoice(list: SpeechSynthesisVoice[]) {
  const plain = list.filter((v) => isSpanish(v) && !/natural|neural/i.test(v.name));
  for (const wanted of RETRO) {
    const found = plain.find((v) => wanted.test(v.name));
    if (found) return found.name;
  }
  return plain[0]?.name ?? "";
}

/** Voces del dispositivo: las de España primero, luego las demás en español y al final las de otros idiomas. */
function readVoices() {
  const rank = (v: SpeechSynthesisVoice) => (/^es[-_]es/i.test(v.lang) ? 0 : isSpanish(v) ? 1 : 2);
  const next = [...(synth()?.getVoices() ?? [])].sort(
    (a, b) => rank(a) - rank(b) || (rank(a) === 2 ? a.lang.localeCompare(b.lang) : 0) || a.name.localeCompare(b.name, "es"),
  );
  if (next.map((v) => v.voiceURI).join() !== voices.map((v) => v.voiceURI).join()) voices = next;
  return voices;
}

function subscribe(listener: () => void) {
  const s = synth();
  // Safari antiguo no avisa: se quedan las que haya al abrir.
  s?.addEventListener?.("voiceschanged", listener);
  return () => s?.removeEventListener?.("voiceschanged", listener);
}

export function useVoices() {
  return useSyncExternalStore(subscribe, readVoices, () => EMPTY);
}

/** Boca: 0 cerrada, 1 entreabierta, 2 abierta, 3 muy abierta, 4 redonda. */
export type Mouth = 0 | 1 | 2 | 3 | 4;

function mouthFor(char: string): Mouth {
  const c = char.toLowerCase().normalize("NFD")[0] ?? "";
  if (c === "a") return 3;
  if (c === "e") return 2;
  if (c === "o" || c === "u") return 4;
  if (c === "i" || /[cdgjklnqrstxyz]/.test(c)) return 1;
  return 0;
}

/** Chrome corta las frases muy largas: se dice de punto en punto. */
function chunksOf(text: string) {
  const out: { text: string; start: number }[] = [];
  for (const match of text.matchAll(/[^.!?…]+[.!?…]*\s*|[.!?…]+\s*/g)) {
    const last = out.at(-1);
    if (last && last.text.length + match[0].length <= 140) last.text += match[0];
    else out.push({ text: match[0], start: match.index });
  }
  return out;
}

type Speech = {
  text: string;
  voice: CharacterVoice;
  silent: boolean;
  /** Por qué letra va y cómo tiene la boca. */
  onProgress: (index: number, mouth: Mouth) => void;
  onEnd: () => void;
};

/** Lo que se espera a la voz de una persona antes de seguir con la del dispositivo. */
const CLIP_WAIT = 9000;

/** Dice una frase. Devuelve cómo callarla. */
export function speak(speech: Speech): () => void {
  return speech.voice.clone && !speech.silent ? speakClip(speech) : speakDevice(speech);
}

/** Con la voz de una persona. Si no llega a tiempo, sigue la del dispositivo. */
function speakClip(speech: Speech): () => void {
  const { text, voice, onProgress, onEnd } = speech;
  let settled = false;
  let timer: number | undefined;
  let quiet: (() => void) | undefined;

  const fallback = () => {
    if (settled) return;
    settled = true;
    window.clearTimeout(wait);
    quiet = speakDevice(speech);
  };
  const wait = window.setTimeout(fallback, CLIP_WAIT);

  loadClip(voice, text).then((buffer) => {
    if (settled) return;
    const finish = () => {
      quiet?.();
      quiet = undefined;
      onProgress(text.length, 0);
      onEnd();
    };
    const clip = playClip(buffer, finish);
    if (!clip) return fallback();
    settled = true;
    window.clearTimeout(wait);
    const ms = buffer.duration * 1000;
    const since = performance.now();
    timer = window.setInterval(() => {
      const i = Math.min(text.length - 1, Math.floor(((performance.now() - since) / ms) * text.length));
      onProgress(i, clip.level() < 0.02 ? 0 : mouthFor(text[i]) || 1);
    }, 75);
    // Por si el navegador no deja sonar y nunca avisa del final.
    const guard = window.setTimeout(finish, ms + 2500);
    quiet = () => {
      window.clearInterval(timer);
      window.clearTimeout(guard);
      clip.stop();
    };
  }, fallback);

  return () => {
    settled = true;
    window.clearTimeout(wait);
    quiet?.();
    quiet = undefined;
  };
}

function speakDevice({ text, voice, silent, onProgress, onEnd }: Speech): () => void {
  const s = synth();
  const chunks = chunksOf(text);
  const perChar = 68 / voice.rate;
  let stopped = false;
  let timer: number | undefined;
  let guard: number | undefined;
  // Los que hacen ruiditos no usan la voz del dispositivo.
  const sound = silent || voice.sound === "words" ? null : voice.sound;
  let usingVoice = !silent && !sound && s !== null;
  // Guardada aquí para que el navegador no la olvide a mitad de frase.
  let current: SpeechSynthesisUtterance | null = null;

  function clear() {
    window.clearInterval(timer);
    window.clearTimeout(guard);
  }

  function drop() {
    if (current) {
      current.onstart = null;
      current.onend = null;
      current.onerror = null;
      current.onboundary = null;
      current = null;
      s?.cancel();
    }
  }

  function run(n: number) {
    clear();
    if (stopped) return;
    const chunk = chunks[n];
    if (!chunk) {
      onProgress(text.length, 0);
      onEnd();
      return;
    }
    let from = 0;
    let since = performance.now();
    let babbled = -2;
    const move = (finishes: boolean) => {
      since = performance.now();
      timer = window.setInterval(() => {
        const i = from + Math.floor((performance.now() - since) / perChar);
        if (i >= chunk.text.length) {
          onProgress(chunk.start + chunk.text.length, 0);
          if (finishes) run(n + 1);
          return;
        }
        onProgress(chunk.start + i, mouthFor(chunk.text[i]));
        if (sound && i - babbled >= 2 && /\p{L}/u.test(chunk.text[i])) {
          babbled = i;
          babble(sound, chunk.text[i], voice.pitch);
        }
      }, 75);
    };
    const mute = () => {
      // Sin voz disponible (o bloqueada): el resto, en silencio.
      clear();
      drop();
      usingVoice = false;
      from = 0;
      move(true);
    };
    if (!usingVoice || !s || !/[\p{L}\p{N}]/u.test(chunk.text)) {
      move(true);
      return;
    }

    const u = new SpeechSynthesisUtterance(chunk.text);
    current = u;
    const list = readVoices();
    const chosen = list.find((v) => v.name === voice.name) ?? list.find(isSpanish);
    if (chosen) u.voice = chosen;
    u.lang = chosen?.lang ?? "es-ES";
    u.pitch = voice.pitch;
    u.rate = voice.rate;
    u.onstart = () => {
      window.clearTimeout(guard);
      move(false);
      // Por si el navegador no avisa del final.
      guard = window.setTimeout(() => {
        drop();
        run(n + 1);
      }, chunk.text.length * perChar * 3 + 5000);
    };
    u.onboundary = (e) => {
      from = e.charIndex;
      since = performance.now();
    };
    u.onend = () => {
      current = null;
      run(n + 1);
    };
    u.onerror = mute;
    guard = window.setTimeout(mute, 4000);
    s.speak(u);
  }

  if (usingVoice) s?.cancel();
  run(0);
  return () => {
    stopped = true;
    clear();
    drop();
  };
}
