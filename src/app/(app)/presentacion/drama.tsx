"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Shockwave, SpeedLines } from "./anime-fx";
import { EpicTitle, SLAM } from "./epic-title";
import { EASE_OUT } from "./stage";

/** Vibra el móvil, si sabe (Android sí; iPhone no). */
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // Sin vibración: no pasa nada.
  }
}

/**
 * Latidos antes del sobre: empiezan lentos y van acelerando hasta `until`
 * (ms desde que empieza el destape). Devuelve cuándo suena cada uno.
 */
export function heartbeatTimes(from: number, until: number) {
  const times: number[] = [];
  let t = from;
  while (t < until) {
    times.push(t);
    const progress = (t - from) / Math.max(1, until - from);
    t += 1050 - progress * 600;
  }
  return times;
}

/**
 * La sala a oscuras: cada latido hace un pulso de luz, y antes de abrir el
 * sobre sale la cuenta atrás 3, 2, 1 (en el móvil, además, vibra).
 */
export function DramaLayer({
  beat,
  count,
  dark,
  black,
  reduce,
}: {
  beat: number;
  count: number | null;
  dark: boolean;
  /** Apagón total, justo antes de que salga quien gana. */
  black: boolean;
  reduce: boolean;
}) {
  // 3 → 1, 2 → 2, 1 → 3: cada golpe, más fuerte.
  const force = count === null ? 0 : 4 - count;
  return (
    <>
      {!reduce && count !== null && (
        <div key={count} aria-hidden className="pointer-events-none absolute inset-0 z-[29]">
          <SpeedLines strong={force > 1} delay={0.1} />
          {force === 3 && <Shockwave delay={0.12} />}
        </div>
      )}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[5] bg-[rgb(4_7_8)]"
        initial={false}
        animate={{ opacity: dark ? 0.55 : 0 }}
        transition={{ duration: 1.2, ease: "easeInOut" }}
      />
      {!reduce && beat > 0 && (
        <motion.div
          key={beat}
          aria-hidden
          className="drama-pulse pointer-events-none absolute inset-0 z-[6]"
          initial={{ opacity: 0.9 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.55, ease: EASE_OUT }}
        />
      )}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[40] bg-black"
        initial={false}
        animate={{ opacity: black ? 1 : 0 }}
        transition={{ duration: 0.16 }}
      />
      <div aria-live="assertive" className="pointer-events-none absolute inset-x-0 top-[5vh] z-[30] flex justify-center">
        <AnimatePresence mode="popLayout">
          {count !== null && (
            <motion.span
              key={count}
              // Cada número es mayor y viene de más cerca que el anterior.
              className="origin-top"
              style={{ fontSize: `clamp(${84 + force * 14}px, ${17 + force * 3}vmin, 340px)` }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.9 + force * 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.7, transition: { duration: 0.2 } }}
              transition={{ duration: reduce ? 0.3 : 0.26, ease: SLAM }}
            >
              <span className={`block ${reduce ? "" : "count-hit"}`} style={{ "--force": force } as React.CSSProperties}>
                <EpicTitle text={String(count)} />
              </span>
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}

/** En el móvil del ganador: pantalla dorada, «¡HAS GANADO!» y vibración. */
export function YouWon({ id, title, reduce }: { id: string; title: string; reduce: boolean }) {
  const storageKey = `premios-ganado-${id}`;
  const [closed, setClosed] = useState(() => {
    try {
      return window.sessionStorage.getItem(storageKey) === "1";
    } catch {
      return false;
    }
  });
  if (closed) return null;
  function close() {
    setClosed(true);
    try {
      window.sessionStorage.setItem(storageKey, "1");
    } catch {
      // Sin almacenamiento: solo dura esta visita.
    }
  }
  return (
    <motion.button
      type="button"
      className="you-won fixed inset-0 z-[60] grid place-items-center p-8 text-center"
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.08 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.6, ease: EASE_OUT }}
      onAnimationStart={() => buzz([400, 120, 400, 120, 900])}
      onClick={(e) => {
        e.stopPropagation();
        close();
      }}
      aria-label="¡Has ganado! Toca para cerrar"
    >
      <span>
        <span className="block text-[clamp(16px,4.5vw,22px)] font-extrabold tracking-[0.08em] uppercase">{title}</span>
        <span className="title-serif mt-4 block text-[clamp(54px,16vw,120px)] leading-[0.95]">¡Has ganado!</span>
        <span className="mt-8 block text-[16px] font-bold opacity-80">Sube a recogerlo. Toca para cerrar.</span>
      </span>
    </motion.button>
  );
}
