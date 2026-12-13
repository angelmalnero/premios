"use client";

import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { type Beat, detectBeat } from "@/lib/beat";
import { galaCategories } from "@/lib/gala";
import { loadSong, songPosition } from "@/lib/music";
import type { ShowData, ShowSlide } from "@/lib/types";
import { EASE_OUT, Embers, Kicker, MaskedWords, rand } from "./stage";

/** Un plano del tráiler; `beats` es cuánto dura, en golpes de la canción. */
type Shot =
  | { kind: "text"; text: string; beats: number }
  | { kind: "photo"; src: string; fast: boolean; beats: number }
  | { kind: "name"; name: string; src: string | null; beats: number }
  | { kind: "quote"; text: string; beats: number }
  | { kind: "category"; title: string; beats: number }
  | { kind: "black"; beats: number }
  | { kind: "title"; beats: number };

const TARGET_SECONDS = 75;
const FALLBACK: Beat = { bpm: 120, offset: 0 };

/** Baraja estable: el mismo tráiler cada vez que se pone. */
function shuffle<T>(list: T[], seed: number) {
  return list
    .map((item, i) => ({ item, key: rand(i, seed) }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.item);
}

/** Guion del tráiler: fotos, nominados con su cara, frases, premios y el título. */
function buildShots(slide: ShowSlide, data: ShowData): Shot[] {
  const seed = [...slide.id].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  const photos = shuffle(slide.photos, seed);
  const categories = galaCategories(data);
  const seen = new Set<string>();
  const people = shuffle(
    categories.flatMap((c) => c.nominees).filter((n) => !seen.has(n.name) && Boolean(seen.add(n.name))),
    seed + 1,
  ).slice(0, 10);
  const quotes = shuffle(
    categories.flatMap((c) => c.nominees.flatMap((n) => n.reasons)).filter((r) => r.length >= 10 && r.length <= 90),
    seed + 2,
  ).slice(0, 3);

  const shots: Shot[] = [{ kind: "black", beats: 2 }, { kind: "text", text: "Este año…", beats: 6 }];
  for (const src of photos.slice(0, 8)) shots.push({ kind: "photo", src, fast: false, beats: 2 });
  if (people.length) {
    shots.push({ kind: "text", text: "Hubo de todo.", beats: 4 });
    for (const n of people) shots.push({ kind: "name", name: n.name, src: n.image, beats: 2 });
  }
  if (quotes.length) {
    shots.push({ kind: "text", text: "Y se dijeron cosas.", beats: 4 });
    for (const q of quotes) shots.push({ kind: "quote", text: q, beats: 4 });
  }
  shots.push({ kind: "text", text: "Pero solo uno se lo lleva.", beats: 4 });
  for (const src of photos.slice(8, 24)) shots.push({ kind: "photo", src, fast: true, beats: 1 });
  for (const c of categories.slice(0, 8)) shots.push({ kind: "category", title: c.title, beats: 1 });
  shots.push({ kind: "black", beats: 2 }, { kind: "text", text: "Esta noche…", beats: 6 }, { kind: "title", beats: 9999 });
  return shots;
}

/**
 * El tráiler de la gala: un montaje que se hace solo y corta al ritmo de su
 * canción (en la pantalla grande sigue la canción que suena; en los móviles,
 * un reloj).
 */
export function TrailerSlide({
  slide,
  data,
  withMusic,
  reduce,
}: {
  slide: ShowSlide;
  data: ShowData;
  /** Suena su canción en esta pantalla: se sigue su ritmo. */
  withMusic: boolean;
  reduce: boolean;
}) {
  const shots = useMemo(() => buildShots(slide, data), [slide, data]);
  const song = withMusic && slide.song ? data.music.songs.find((s) => s.id === slide.song) ?? null : null;
  const [beat, setBeat] = useState<Beat | null>(song ? null : FALLBACK);
  const [pos, setPos] = useState(0);

  // El ritmo de la canción (se calcula una vez y se guarda).
  useEffect(() => {
    if (!song) return;
    let alive = true;
    const timer = window.setTimeout(() => alive && setBeat((b) => b ?? FALLBACK), 6000);
    loadSong(song)
      .then((url) => detectBeat(url))
      .then((found) => alive && setBeat(found ?? FALLBACK))
      .catch(() => alive && setBeat(FALLBACK));
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [song]);

  // Golpes cortos con canciones rápidas: cada plano dura el doble.
  const bpm = beat?.bpm ?? FALLBACK.bpm;
  const baseBeats = shots.slice(0, -1).reduce((n, s) => n + s.beats, 0);
  const unit = Math.abs((baseBeats * 2 * 60) / bpm - TARGET_SECONDS) < Math.abs((baseBeats * 60) / bpm - TARGET_SECONDS) ? 2 : 1;
  const starts = useMemo(() => {
    const list: number[] = [];
    let total = 0;
    for (const s of shots) {
      list.push(total);
      total += s.beats * unit;
    }
    return list;
  }, [shots, unit]);

  // Reloj: el segundo de la canción si suena; si no, el tiempo desde que empezó.
  const songId = song?.id ?? null;
  const ready = beat !== null;
  const startedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!ready || !beat) return;
    let frame = 0;
    const began = performance.now();
    const tick = () => {
      const fromSong = songId ? songPosition(songId) : null;
      let seconds: number;
      if (fromSong !== null) seconds = fromSong - beat.offset;
      else if (songId && performance.now() - began < 5000) seconds = 0; // Esperando a que suene.
      else {
        startedAt.current ??= performance.now();
        seconds = (performance.now() - startedAt.current) / 1000;
      }
      const b = Math.max(0, (seconds * beat.bpm) / 60);
      let i = 0;
      while (i + 1 < starts.length && starts[i + 1] <= b) i++;
      setPos((p) => (p === i ? p : i));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ready, beat, songId, starts]);

  const shot = shots[pos];
  const seconds = ((shot.beats * unit * 60) / bpm).toFixed(2);

  return (
    <div className="relative h-full overflow-hidden bg-black" aria-label={`Tráiler: ${data.eventName}`}>
      <div key={pos} className="absolute inset-0">
        {(shot.kind === "photo" || (shot.kind === "name" && shot.src)) && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shot.kind === "photo" ? shot.src : (shot.src ?? "")}
            alt=""
            draggable={false}
            className={`absolute inset-0 h-full w-full object-cover ${reduce ? "" : "trailer-kb"} ${
              shot.kind === "name" ? "opacity-45" : ""
            }`}
            style={
              reduce
                ? undefined
                : ({
                    animationDuration: `${seconds}s`,
                    transformOrigin: `${Math.round(rand(pos, 7) * 100)}% ${Math.round(rand(pos, 11) * 100)}%`,
                  } as React.CSSProperties)
            }
          />
        )}
        {shot.kind === "photo" && shot.fast && !reduce && <div aria-hidden className="trailer-flash absolute inset-0" />}

        {shot.kind === "text" && (
          <TrailerText reduce={reduce}>
            <p className="title-serif text-[clamp(44px,7vw,130px)] leading-[1.02] text-fg">{shot.text}</p>
          </TrailerText>
        )}
        {shot.kind === "name" && (
          <TrailerText reduce={reduce}>
            <Kicker>Nominado</Kicker>
            <p className="title-serif mt-[1.5vmin] text-[clamp(56px,10vw,190px)] leading-[0.95] text-fg">{shot.name}</p>
          </TrailerText>
        )}
        {shot.kind === "quote" && (
          <TrailerText reduce={reduce}>
            <p className="max-w-[24ch] font-serif text-[clamp(34px,5vw,84px)] leading-[1.1] text-fg italic">«{shot.text}»</p>
          </TrailerText>
        )}
        {shot.kind === "category" && (
          <TrailerText reduce={reduce}>
            <Kicker>Esta noche se decide</Kicker>
            <p className="mt-[1.5vmin] text-[clamp(40px,6.5vw,120px)] leading-[0.98] font-extrabold text-fg uppercase">
              {shot.title}
            </p>
          </TrailerText>
        )}
        {shot.kind === "title" && (
          <div className="stage-warm absolute inset-0 grid place-items-center p-[6vmin] text-center">
            <Embers count={40} reduce={reduce} />
            {!reduce && <div aria-hidden className="trailer-flash absolute inset-0" />}
            <div className="relative">
              <Kicker>Esta noche</Kicker>
              <h2 className="title-serif mt-[2vmin] text-[clamp(64px,12vw,230px)] leading-[0.92] text-fg">
                <MaskedWords text={data.eventName} delay={0.2} reduce={reduce} />
              </h2>
            </div>
          </div>
        )}
      </div>
      {/* Bandas de cine */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[9vh] bg-black" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[9vh] bg-black" />
    </div>
  );
}

function TrailerText({ children, reduce }: { children: React.ReactNode; reduce: boolean }) {
  return (
    <div className="absolute inset-0 grid place-items-center p-[8vmin] text-center">
      <motion.div
        initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.12 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, ease: EASE_OUT }}
      >
        {children}
      </motion.div>
    </div>
  );
}
