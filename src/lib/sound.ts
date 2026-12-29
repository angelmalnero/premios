"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { VoiceSound } from "./characters";

// Efectos de sonido de la gala, sintetizados en el navegador: no hay
// archivos de audio ni música con derechos. El navegador solo deja sonar
// después de que alguien toque la pantalla o una tecla.

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let master: GainNode | null = null;
let sfxLevel = 0.8;

/** Volumen de los efectos (redoble, fanfarria, tic-tac…), de 0 a 1. */
export function setSfxVolume(level: number) {
  sfxLevel = Math.max(0, Math.min(1, level));
  if (master) master.gain.value = sfxLevel;
}

/** Salida de todos los efectos, pasando por su volumen. */
function output(ac: AudioContext) {
  if (!master || master.context !== ac) {
    master = ac.createGain();
    master.gain.value = sfxLevel;
    master.connect(ac.destination);
  }
  return master;
}

function audio() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

export async function decodeClip(bytes: ArrayBuffer): Promise<AudioBuffer> {
  const ac = audio();
  if (!ac) throw new Error("Este navegador no puede reproducir audio.");
  return ac.decodeAudioData(bytes);
}

/** Reproduce una frase grabada. level() dice lo fuerte que suena ahora (0 a 1). */
export function playClip(buffer: AudioBuffer, onEnd: () => void) {
  const ac = audio();
  if (!ac) return null;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const meter = ac.createAnalyser();
  meter.fftSize = 512;
  const wave = new Float32Array(meter.fftSize);
  src.connect(meter).connect(ac.destination);
  src.onended = onEnd;
  src.start();
  return {
    level() {
      meter.getFloatTimeDomainData(wave);
      return Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length);
    },
    stop() {
      src.onended = null;
      src.stop();
      src.disconnect();
      meter.disconnect();
    },
  };
}

function noiseBuffer(ac: AudioContext) {
  if (noise) return noise;
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

/** Despierta el audio en el primer toque, para que luego pueda sonar solo. */
export function unlockAudio() {
  audio();
}

/** Golpe corto de caja: ruido filtrado con caída rápida. */
function snare(ac: AudioContext, at: number, gain: number, out: AudioNode) {
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1800;
  band.Q.value = 0.8;
  const env = ac.createGain();
  env.gain.setValueAtTime(gain, at);
  env.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
  src.connect(band).connect(env).connect(out);
  src.start(at, Math.random() * 0.5, 0.1);
}

/** Redoble que acelera y sube durante `seconds`. Devuelve cómo pararlo. */
export function drumroll(seconds: number) {
  const ac = audio();
  if (!ac) return () => {};
  const out = ac.createGain();
  out.gain.value = 0.55;
  out.connect(output(ac));
  const start = ac.currentTime + 0.02;
  let t = 0;
  while (t < seconds) {
    const progress = t / seconds;
    snare(ac, start + t, 0.12 + progress * 0.5, out);
    t += 0.075 - progress * 0.04;
  }
  return () => {
    out.gain.cancelScheduledValues(ac.currentTime);
    out.gain.setValueAtTime(out.gain.value, ac.currentTime);
    out.gain.linearRampToValueAtTime(0, ac.currentTime + 0.08);
    window.setTimeout(() => out.disconnect(), 200);
  };
}

/** Nota de metal: dientes de sierra filtrados, ataque corto. */
function brass(ac: AudioContext, freq: number, at: number, length: number, out: AudioNode) {
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(0.22, at + 0.04);
  env.gain.setValueAtTime(0.22, at + length * 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(900, at);
  filter.frequency.linearRampToValueAtTime(3200, at + 0.08);
  filter.connect(env).connect(out);
  for (const detune of [-6, 6]) {
    const osc = ac.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = freq;
    osc.detune.value = detune;
    osc.connect(filter);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

/** Fanfarria de ganador: arpegio y acorde final, con un platillo. */
export function fanfare() {
  const ac = audio();
  if (!ac) return;
  const out = ac.createGain();
  out.gain.value = 0.5;
  out.connect(output(ac));
  const t = ac.currentTime + 0.03;
  const C5 = 523.25;
  const E5 = 659.25;
  const G5 = 783.99;
  const C6 = 1046.5;
  brass(ac, C5, t, 0.16, out);
  brass(ac, E5, t + 0.15, 0.16, out);
  brass(ac, G5, t + 0.3, 0.16, out);
  for (const f of [C5, E5, G5, C6]) brass(ac, f, t + 0.46, 1.5, out);

  // Platillo: ruido agudo que se apaga despacio.
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const high = ac.createBiquadFilter();
  high.type = "highpass";
  high.frequency.value = 5000;
  const env = ac.createGain();
  env.gain.setValueAtTime(0.35, t + 0.46);
  env.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
  src.connect(high).connect(env).connect(out);
  src.start(t + 0.46, 0, 1.8);
  window.setTimeout(() => out.disconnect(), 3000);
}

/** Se enciende un foco: el golpe del interruptor y un zumbido corto. */
export function spotOn() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const thump = ac.createOscillator();
  thump.type = "sine";
  thump.frequency.setValueAtTime(130, t);
  thump.frequency.exponentialRampToValueAtTime(48, t + 0.16);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.5, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  thump.connect(env).connect(output(ac));
  thump.start(t);
  thump.stop(t + 0.26);
  snare(ac, t, 0.22, output(ac));
}

/** El lacre que cruje: del 1 al 3 se agrieta; el 4 se parte y se abre el papel. */
export function crack(level: number) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const out = output(ac);
  const snaps = level >= 4 ? 7 : 1 + level;
  for (let k = 0; k < snaps; k++) snare(ac, t + k * 0.028 + Math.random() * 0.012, 0.16 + level * 0.09 - k * 0.02, out);
  if (level < 4) return;
  // El papel que se despliega y sale.
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const high = ac.createBiquadFilter();
  high.type = "bandpass";
  high.Q.value = 0.6;
  high.frequency.setValueAtTime(2600, t + 0.3);
  high.frequency.linearRampToValueAtTime(5200, t + 0.95);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, t + 0.3);
  env.gain.exponentialRampToValueAtTime(0.12, t + 0.5);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
  src.connect(high).connect(env).connect(out);
  src.start(t + 0.3, 0, 0.95);
}

/** Un golpe seco y grave, de algo pesado que cae. `power` de 0 a 1. */
export function impact(power = 0.7) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const out = output(ac);
  const thump = ac.createOscillator();
  thump.type = "sine";
  thump.frequency.setValueAtTime(150, t);
  thump.frequency.exponentialRampToValueAtTime(34, t + 0.3);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.35 + power * 0.5, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.3 + power * 0.25);
  thump.connect(env).connect(out);
  thump.start(t);
  thump.stop(t + 0.6);
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const low = ac.createBiquadFilter();
  low.type = "lowpass";
  low.frequency.setValueAtTime(3200, t);
  low.frequency.exponentialRampToValueAtTime(180, t + 0.3);
  const air = ac.createGain();
  air.gain.setValueAtTime(0.15 + power * 0.3, t);
  air.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
  src.connect(low).connect(air).connect(out);
  src.start(t, Math.random() * 0.5, 0.4);
}

/** Un tajo: aire cortado, muy corto. */
export function slash() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.6;
  band.frequency.setValueAtTime(1400, t);
  band.frequency.exponentialRampToValueAtTime(7200, t + 0.12);
  band.frequency.exponentialRampToValueAtTime(2200, t + 0.26);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.55, t + 0.08);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  src.connect(band).connect(env).connect(output(ac));
  src.start(t, Math.random() * 0.5, 0.3);
}

/** El telón que corre: aire que sube y se va. */
export function whoosh() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 0.7;
  band.frequency.setValueAtTime(240, t);
  band.frequency.exponentialRampToValueAtTime(1100, t + 0.8);
  band.frequency.exponentialRampToValueAtTime(320, t + 1.8);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.3, t + 0.7);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
  src.connect(band).connect(env).connect(output(ac));
  src.start(t);
  src.stop(t + 1.85);
}

let clapping: AudioBuffer | null = null;

/** Tres segundos de mucha gente aplaudiendo, en estéreo y sin costura al repetirse. */
function clapBuffer(ac: AudioContext) {
  if (clapping) return clapping;
  const rate = ac.sampleRate;
  const length = rate * 3;
  clapping = ac.createBuffer(2, length, rate);
  for (let channel = 0; channel < 2; channel++) {
    const data = clapping.getChannelData(channel);
    for (let k = 0; k < 420; k++) {
      const from = Math.floor(Math.random() * length);
      const loud = 0.08 + Math.random() ** 2 * 0.34;
      const size = Math.floor(rate * (0.012 + Math.random() * 0.02));
      for (let i = 0; i < size; i++) data[(from + i) % length] += (Math.random() * 2 - 1) * loud * Math.exp((-5 * i) / size);
    }
  }
  return clapping;
}

/** Aplauso del público durante `seconds`, que crece y se va apagando. */
export function applause(seconds: number, level = 1) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  const src = ac.createBufferSource();
  src.buffer = clapBuffer(ac);
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1500;
  band.Q.value = 0.45;
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.6 * level, t + 0.6);
  env.gain.setValueAtTime(0.6 * level, t + seconds * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  src.connect(band).connect(env).connect(output(ac));
  src.start(t);
  src.stop(t + seconds + 0.05);
}

/** Toque suave: un nominado queda fuera. */
export function tick() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  const osc = ac.createOscillator();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(420, t);
  osc.frequency.exponentialRampToValueAtTime(220, t + 0.12);
  const env = ac.createGain();
  env.gain.setValueAtTime(0.12, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(env).connect(output(ac));
  osc.start(t);
  osc.stop(t + 0.16);
}

const KEY = "premios-sonido";
const listeners = new Set<() => void>();
let memory: string | null = null;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readStored() {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}

/** Sonido sí o no, recordado en este dispositivo. */
export function useSoundSetting(fallback: boolean) {
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  const on = stored === null ? fallback : stored === "1";
  const set = useCallback((value: boolean) => {
    memory = value ? "1" : "0";
    try {
      window.localStorage.setItem(KEY, memory);
    } catch {
      // Sin almacenamiento (modo privado): solo dura esta visita.
    }
    if (value) unlockAudio();
    listeners.forEach((listener) => listener());
  }, []);
  return [on, set] as const;
}

/** Un latido (pum-pum), grave y corto. `strength` de 0 a 1. */
export function heartbeat(strength = 0.6) {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  for (const [offset, gain] of [
    [0, 0.5],
    [0.16, 0.34],
  ] as const) {
    const osc = ac.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(78, t + offset);
    osc.frequency.exponentialRampToValueAtTime(42, t + offset + 0.14);
    const env = ac.createGain();
    env.gain.setValueAtTime(0.0001, t + offset);
    env.gain.exponentialRampToValueAtTime(gain * (0.4 + strength), t + offset + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t + offset + 0.2);
    osc.connect(env).connect(output(ac));
    osc.start(t + offset);
    osc.stop(t + offset + 0.22);
  }
}

/** Disparo de cámara: clic seco de obturador. */
export function shutter() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.01;
  for (const [offset, freq] of [
    [0, 3200],
    [0.055, 2200],
  ] as const) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac);
    const band = ac.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = freq;
    const env = ac.createGain();
    env.gain.setValueAtTime(0.28, t + offset);
    env.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.05);
    src.connect(band).connect(env).connect(output(ac));
    src.start(t + offset, Math.random() * 0.5, 0.06);
  }
}

/** Ruidito de una letra, para los personajes que no hablan con palabras. */
export function babble(kind: Exclude<VoiceSound, "words">, letter: string, pitch: number) {
  const ac = audio();
  if (!ac) return;
  const at = ac.currentTime;
  // Cada letra suena siempre igual: así parece un idioma.
  const step = 2 ** (((letter.toLowerCase().codePointAt(0) ?? 97) % 9) / 12);
  const voices = {
    blip: { type: "square", from: 330, to: 330, seconds: 0.07, cutoff: 2400, gain: 0.1 },
    robot: { type: "sawtooth", from: 120, to: 120, seconds: 0.11, cutoff: 1300, gain: 0.22 },
    monster: { type: "sawtooth", from: 74, to: 52, seconds: 0.16, cutoff: 520, gain: 0.45 },
    alien: { type: "sine", from: 420, to: 980, seconds: 0.11, cutoff: 6000, gain: 0.16 },
    bird: { type: "sine", from: 2100, to: 2900, seconds: 0.07, cutoff: 9000, gain: 0.1 },
    trombone: { type: "sawtooth", from: 170, to: 140, seconds: 0.17, cutoff: 700, gain: 0.3 },
  } as const;
  const v = voices[kind];
  const osc = ac.createOscillator();
  osc.type = v.type;
  osc.frequency.setValueAtTime(v.from * step * pitch, at);
  osc.frequency.exponentialRampToValueAtTime(v.to * step * pitch, at + v.seconds);
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = v.cutoff;
  const env = ac.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(v.gain, at + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, at + v.seconds);
  osc.connect(filter).connect(env).connect(output(ac));
  osc.start(at);
  osc.stop(at + v.seconds + 0.02);
}
