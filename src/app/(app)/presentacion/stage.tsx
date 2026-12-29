"use client";

// Piezas de la gala que comparten todas las diapositivas: textos que entran,
// brasas, muro de fotos, confeti.
import confetti from "canvas-confetti";
import { animate, motion } from "motion/react";
import { Fragment, useEffect, useRef, useSyncExternalStore } from "react";

// Curvas fuertes: salida rápida, nada de ease-in.
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const CONFETTI = ["#f2a366", "#ff9f59", "#ffffff", "#639da7"];
/** Pseudoaleatorio estable (mismo valor en servidor y cliente). */
export function rand(i: number, seed: number) {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

const noSubscribe = () => () => {};

/** Dirección de la web (para el QR); en el servidor no se sabe. */
export function useOrigin() {
  return useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
}

/** Palabras que suben desde una máscara, una detrás de otra. */
export function MaskedWords({
  text,
  delay = 0,
  reduce,
}: {
  text: string;
  delay?: number;
  reduce: boolean;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <>
      {words.map((word, i) => (
        <Fragment key={i}>
          <span className="-mb-[0.1em] inline-block overflow-hidden pb-[0.1em] align-top">
            <motion.span
              className="inline-block"
              initial={reduce ? { opacity: 0 } : { y: "110%" }}
              animate={reduce ? { opacity: 1 } : { y: "0%" }}
              transition={{ delay: delay + i * 0.07, duration: 0.85, ease: EASE_OUT }}
            >
              {word}
            </motion.span>
          </span>
          {i < words.length - 1 && " "}
        </Fragment>
      ))}
    </>
  );
}

export function FadeIn({
  delay = 0,
  reduce,
  className,
  children,
}: {
  delay?: number;
  reduce: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.6, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

/** Rótulo naranja que encabeza cada diapositiva. */
export function Kicker({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[clamp(16px,1.6vw,26px)] font-bold text-primary">
      {children}
    </p>
  );
}

/** Línea naranja que cruza bajo los títulos. */
export function Sweep({ delay, reduce }: { delay: number; reduce: boolean }) {
  return (
    <motion.div
      aria-hidden
      className="mt-[3vmin] h-[3px] w-[min(60vw,760px)] origin-left bg-primary shadow-glow-primary"
      initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
      animate={reduce ? { opacity: 1 } : { scaleX: 1 }}
      transition={{ delay, duration: 1.1, ease: EASE_IN_OUT }}
    />
  );
}

/** Número que cuenta desde cero. */
export function CountUp({
  to,
  delay = 0,
  duration = 1.4,
  reduce,
}: {
  to: number;
  delay?: number;
  duration?: number;
  reduce: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reduce || to === 0) return;
    const controls = animate(0, to, {
      delay,
      duration,
      ease: EASE_OUT,
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = String(Math.round(v));
      },
    });
    return () => controls.stop();
  }, [to, delay, duration, reduce]);
  return (
    <span ref={ref} className="tabular">
      {reduce ? to : 0}
    </span>
  );
}

/** Brasas naranjas que suben. */
export function Embers({ count, reduce }: { count: number; reduce: boolean }) {
  if (reduce) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + rand(i, 1) * 5;
        return (
          <span
            key={i}
            className="ember"
            style={
              {
                left: `${rand(i, 2) * 100}%`,
                width: size,
                height: size,
                animationDuration: `${7 + rand(i, 3) * 8}s`,
                animationDelay: `${-rand(i, 4) * 15}s`,
                "--drift": `${(rand(i, 5) - 0.5) * 140}px`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Muro inclinado con fotos del álbum, de fondo. */
export function PhotoWall({ photos, reduce }: { photos: string[]; reduce: boolean }) {
  if (photos.length === 0) return null;
  const tiles = Array.from({ length: 48 }, (_, i) => photos[i % photos.length]);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className={`photo-wall opacity-50 ${reduce ? "" : "photo-wall-drift"}`}>
        {tiles.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={i}
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            className="aspect-square w-full rounded-md object-cover"
          />
        ))}
      </div>
      <div className="wall-shade absolute inset-0" />
    </div>
  );
}

/** Foto del álbum de fondo, oscurecida para que se lea el texto encima. */
export function Backdrop({ src, reduce }: { src: string | null; reduce: boolean }) {
  if (!src) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        draggable={false}
        className={`h-full w-full object-cover opacity-30 ${reduce ? "" : "backdrop-drift"}`}
      />
      <div className="backdrop-shade absolute inset-0" />
    </div>
  );
}

export function burstFrom(el: HTMLElement | undefined) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  confetti({
    particleCount: 80,
    spread: 90,
    startVelocity: 40,
    origin: {
      x: (r.left + r.width / 2) / window.innerWidth,
      y: (r.top + r.height / 3) / window.innerHeight,
    },
    colors: CONFETTI,
    zIndex: 45,
    scalar: 0.9,
    disableForReducedMotion: true,
  });
}

/** Lo grande que es la fiesta: premio menor, normal o principal. */
export type Tier = "minor" | "other" | "main";

/** Ráfagas de confeti desde abajo y lluvia después; más cuanto mayor es el premio. */
export function useCelebration(active: boolean, reduce: boolean, tier: Tier = "other") {
  useEffect(() => {
    if (reduce || !active) return;
    const burst = (x: number, angle: number, count: number) =>
      confetti({
        particleCount: count,
        angle,
        spread: 70,
        startVelocity: 64,
        origin: { x, y: 0.95 },
        colors: CONFETTI,
        zIndex: 45,
        disableForReducedMotion: true,
      });
    let frame = 0;
    let rainUntil = 0;
    const rain = () => {
      if (performance.now() > rainUntil) return;
      confetti({
        particleCount: 2,
        startVelocity: 0,
        ticks: 320,
        gravity: 0.55,
        drift: Math.random() - 0.5,
        origin: { x: Math.random(), y: -0.05 },
        colors: CONFETTI,
        scalar: 1.1,
        zIndex: 45,
        disableForReducedMotion: true,
      });
      frame = requestAnimationFrame(rain);
    };
    if (tier === "minor") {
      const timer = window.setTimeout(() => {
        burst(0.08, 60, 60);
        burst(0.92, 120, 60);
      }, 550);
      return () => window.clearTimeout(timer);
    }
    const main = tier === "main";
    // El premio principal sigue lanzando mientras dura el aplauso.
    const encores = main
      ? [2400, 3500, 4700].map((ms, i) =>
          window.setTimeout(() => {
            burst(0.08 + i * 0.1, 62 + i * 6, 110);
            burst(0.92 - i * 0.1, 118 - i * 6, 110);
          }, ms),
        )
      : [];
    const timers = [
      ...encores,
      window.setTimeout(() => {
        burst(0.08, 60, main ? 170 : 120);
        burst(0.92, 120, main ? 170 : 120);
      }, 550),
      window.setTimeout(() => {
        burst(0.25, 75, 70);
        burst(0.75, 105, 70);
      }, 1150),
      window.setTimeout(() => {
        rainUntil = performance.now() + (main ? 7500 : 3200);
        rain();
      }, 1500),
    ];
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      cancelAnimationFrame(frame);
    };
  }, [active, reduce, tier]);
}
