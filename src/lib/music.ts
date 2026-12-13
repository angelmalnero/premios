"use client";

import { useEffect, useRef, useState } from "react";
import type { ShowSong } from "./types";

// Música de la gala: canciones subidas por el admin. Se descargan a trozos,
// se juntan en el navegador y suenan con fundidos entre una y otra.

const urls = new Map<string, Promise<string>>();

/** Descarga una canción (una sola vez) y devuelve una dirección para sonar. */
export function loadSong(song: ShowSong): Promise<string> {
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

const VOLUME = 0.85;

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
}: {
  want: { id: string; loop: boolean } | null;
  songs: ShowSong[];
  enabled: boolean;
  /** Canciones que vienen pronto: se descargan antes de que hagan falta. */
  upcoming: string[];
}) {
  const [blocked, setBlocked] = useState(false);
  const current = useRef<Track | null>(null);
  const waiting = useRef<HTMLAudioElement | null>(null);
  const request = useRef(0);
  const catalog = useRef(songs);
  useEffect(() => {
    catalog.current = songs;
  });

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
      fade(old, 0, 700, () => old.pause());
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
        const start = () => {
          current.current = { id: song.id, audio, stopFade: fade(audio, VOLUME, 1200) };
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
        current.current = { id, audio, stopFade: fade(audio, VOLUME, 1200) };
        nowPlaying = { id, audio };
        waiting.current = null;
        setBlocked(false);
      })
      .catch(() => {});
  }

  return { blocked: blocked && targetId !== null, resume };
}
