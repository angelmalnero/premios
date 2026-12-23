"use client";

import { useEffect, useRef, useState } from "react";
import type { ShowSong, SoundMix } from "./types";

// Música de la gala: canciones subidas por el admin. Se descargan a trozos,
// se juntan en el navegador y suenan con fundidos entre una y otra.

const urls = new Map<string, Promise<string>>();

/** Descarga una canción (una sola vez) y devuelve una dirección para sonar. */
export function loadSong(song: Pick<ShowSong, "id" | "parts" | "mime"> & { title?: string }): Promise<string> {
  let pending = urls.get(song.id);
  if (!pending) {
    pending = (async () => {
      const parts: ArrayBuffer[] = [];
      for (let i = 0; i < song.parts; i++) {
        const response = await fetch(`/api/songs/${song.id}/${i}`);
        if (!response.ok) throw new Error("No se pudo descargar la canción.");
        parts.push(await response.arrayBuffer());
      }
      return URL.createObjectURL(new Blob(parts, { type: song.mime }));
    })();
    pending.catch(() => urls.delete(song.id));
    urls.set(song.id, pending);
  }
  return pending;
}

/** Volumen al que suena una canción: el general por el suyo propio. */
export function songVolume(song: Pick<ShowSong, "volume">, mix: Pick<SoundMix, "music">) {
  return Math.max(0, Math.min(1, (mix.music / 100) * (song.volume / 100)));
}

/** Empieza en su segundo (para saltarse la intro), cuando ya se sabe cuánto dura. */
function seekStart(audio: HTMLAudioElement, startAt: number) {
  if (startAt <= 0) return;
  const go = () => {
    if (Number.isFinite(audio.duration) && startAt < audio.duration) audio.currentTime = startAt;
  };
  if (audio.readyState >= 1) go();
  else audio.addEventListener("loadedmetadata", go, { once: true });
}

/** Lo que suena ahora mismo (para cortar el tráiler al ritmo). */
let nowPlaying: { id: string; audio: HTMLAudioElement } | null = null;

/** Segundo por el que va la canción `id`, o null si no está sonando. */
export function songPosition(id: string): number | null {
  return nowPlaying && nowPlaying.id === id && !nowPlaying.audio.paused ? nowPlaying.audio.currentTime : null;
}

/** Sube o baja el volumen poco a poco. Devuelve cómo pararlo. */
function fade(audio: HTMLAudioElement, to: number, ms: number, done?: () => void) {
  const from = audio.volume;
  const start = performance.now();
  const id = window.setInterval(() => {
    const k = Math.min(1, (performance.now() - start) / ms);
    audio.volume = Math.max(0, Math.min(1, from + (to - from) * k));
    if (k >= 1) {
      window.clearInterval(id);
      done?.();
    }
  }, 40);
  return () => window.clearInterval(id);
}

type Track = { id: string; audio: HTMLAudioElement; stopFade: () => void };

/**
 * Hace sonar la canción que toca. Si es la misma que ya suena, sigue; si
 * cambia, la anterior se funde y entra la nueva. `blocked`: el navegador no
 * deja sonar hasta que alguien toque la pantalla (se arregla con `resume`).
 */
export function useGalaMusic({
  want,
  songs,
  enabled,
  upcoming,
  mix,
  duck = false,
}: {
  want: { id: string; loop: boolean } | null;
  songs: ShowSong[];
  enabled: boolean;
  /** Volumen general y fundido entre canciones. */
  mix: SoundMix;
  /** Canciones que vienen pronto: se descargan antes de que hagan falta. */
  upcoming: string[];
  /** Alguien está hablando: la música baja para que se oiga. */
  duck?: boolean;
}) {
  const [blocked, setBlocked] = useState(false);
  const current = useRef<Track | null>(null);
  const waiting = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  const catalog = useRef(songs);
  const mixRef = useRef(mix);
  const duckRef = useRef(1);
  useEffect(() => {
    catalog.current = songs;
    mixRef.current = mix;
    duckRef.current = duck ? 0.2 : 1;
  });

  useEffect(() => {
    const track = current.current;
    const song = catalog.current.find((s) => s.id === track?.id);
    if (!track || !song) return;
    track.stopFade();
    track.stopFade = fade(track.audio, songVolume(song, mixRef.current) * (duck ? 0.2 : 1), 350);
  }, [duck]);

  const targetId = enabled && want ? want.id : null;
  const loop = want?.loop ?? false;

  useEffect(() => {
    const token = ++request.current;
    const playing = current.current;
    if (playing && playing.id === targetId) {
      playing.audio.loop = loop;
      return;
    }
    if (playing) {
      playing.stopFade();
      const old = playing.audio;
      fade(old, 0, Math.min(700, mixRef.current.fade || 1), () => old.pause());
      current.current = null;
    }
    waiting.current = null;
    if (!targetId) return;

    const song = catalog.current.find((s) => s.id === targetId);
    if (!song) return;
    loadSong(song)
      .then((url) => {
        if (token !== request.current) return;
        const audio = new Audio(url);
        audio.loop = loop;
        audio.volume = 0;
        seekStart(audio, song.startAt);
        const start = () => {
          const m = mixRef.current;
          current.current = { id: song.id, audio, stopFade: fade(audio, songVolume(song, m) * duckRef.current, m.fade || 1) };
          nowPlaying = { id: song.id, audio };
          waiting.current = null;
          setBlocked(false);
        };
        audio
          .play()
          .then(() => {
            if (token === request.current) start();
            else audio.pause();
          })
          .catch((error: unknown) => {
            if (token !== request.current) return;
            if (error instanceof DOMException && error.name === "NotAllowedError") {
              waiting.current = audio;
              setBlocked(true);
            }
          });
      })
      .catch(() => {
        // Sin la canción, la gala sigue en silencio.
      });
  }, [targetId, loop]);

  // Descarga por adelantado lo que viene.
  const upcomingKey = upcoming.join(",");
  useEffect(() => {
    if (!enabled) return;
    for (const id of upcomingKey ? upcomingKey.split(",") : []) {
      const song = catalog.current.find((s) => s.id === id);
      if (song) loadSong(song).catch(() => {});
    }
  }, [upcomingKey, enabled]);

  // Al salir de la gala, todo calla.
  useEffect(
    () => () => {
      request.current += 1;
      current.current?.stopFade();
      current.current?.audio.pause();
      current.current = null;
    },
    [],
  );

  /** Tras un toque: intenta sonar lo que estaba bloqueado. */
  function resume() {
    const audio = waiting.current;
    if (!audio) return;
    const token = request.current;
    audio
      .play()
      .then(() => {
        if (token !== request.current) {
          audio.pause();
          return;
        }
        const id = targetId;
        if (!id) return;
        const song = catalog.current.find((s) => s.id === id);
        const m = mixRef.current;
        current.current = { id, audio, stopFade: fade(audio, (song ? songVolume(song, m) : m.music / 100) * duckRef.current, m.fade || 1) };
        nowPlaying = { id, audio };
        waiting.current = null;
        setBlocked(false);
      })
      .catch(() => {});
  }

  return { blocked: blocked && targetId !== null, resume };
}
