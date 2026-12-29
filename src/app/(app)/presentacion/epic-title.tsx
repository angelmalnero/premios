"use client";

// Título de anime: letra gruesa, inclinada, con contorno, filo, volumen y un
// frente metálico. Outfit es variable y sus letras son piezas superpuestas: un
// trazo sobre letras transparentes enseña cada pieza. Por eso cada palabra son
// varias copias apiladas y la de delante no lleva trazo.
//
// Para animarlo, mueve SIEMPRE un contenedor de fuera: si se le pone aquí un
// transform, se pierde la inclinación.
import { motion } from "motion/react";
import { Fragment, useEffect, useRef } from "react";

/** Ancho medio de una mayúscula con su contorno, en em: para `bigText`. */
export const EPIC_WIDE = 0.82;

/** Golpe de entrada: se pasa un pelín y se clava. */
export const SLAM: [number, number, number, number] = [0.2, 0, 0, 1.25];

/** De atrás a delante. El resplandor va aparte para no usar filtros. */
const LAYERS = ["glow", "outline", "edge", "depth", "front"] as const;

type Look = {
  tone?: "gold" | "blue";
  /** Segundo en que un destello lo recorre, una vez; luego el brillo late. */
  shineAt?: number;
};

export function EpicTitle({ text, tone = "gold", shineAt }: Look & { text: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  const layers = shineAt === undefined ? LAYERS : [...LAYERS, "shine"];
  return (
    <span className="epic-title" data-tone={tone} data-shine={shineAt === undefined ? undefined : ""}>
      <span className="sr-only">{text}</span>
      {words.map((word, i) => (
        <span key={i} aria-hidden>
          {/* El espacio de verdad deja que el título salte de línea entre palabras. */}
          {i > 0 && " "}
          <span className="epic-word" style={shineAt === undefined ? undefined : ({ "--shine-at": `${(shineAt + i * 0.14).toFixed(2)}s` } as React.CSSProperties)}>
            {layers.map((layer) => (
              <span key={layer} className={`epic-layer epic-${layer}`}>
                {word}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Lo que tarda en caer una palabra hasta que golpea, en segundos. */
const FALL = 0.28;

/**
 * El mismo título, palabra a palabra: `slam` se clava desde delante y `fall`
 * cae desde arriba y rebota. `onLand` avisa de cada golpe con su palabra.
 */
export function EpicWords({
  text,
  tone,
  entrance,
  at = 0,
  gap,
  shineAt,
  reduce,
  onLand,
}: Look & {
  text: string;
  entrance: "slam" | "fall";
  at?: number;
  gap: number;
  reduce: boolean;
  onLand?: (word: HTMLElement, i: number, last: boolean) => void;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  const count = words.length;
  const els = useRef<(HTMLElement | null)[]>([]);
  const latest = useRef(onLand);
  useEffect(() => {
    latest.current = onLand;
  });
  useEffect(() => {
    if (reduce) return;
    const timers = Array.from({ length: count }, (_, i) =>
      window.setTimeout(() => {
        const el = els.current[i];
        if (el) latest.current?.(el, i, i === count - 1);
      }, (at + i * gap + (entrance === "fall" ? FALL : 0.16)) * 1000),
    );
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [count, at, gap, entrance, reduce]);
  const fall = entrance === "fall";
  return (
    <>
      <span className="sr-only">{text}</span>
      {words.map((word, i) => (
        <Fragment key={i}>
          {i > 0 && " "}
          <motion.span
            ref={(el) => {
              els.current[i] = el;
            }}
            aria-hidden
            className={`inline-block ${fall ? "origin-bottom" : ""}`}
            initial={reduce ? { opacity: 0 } : fall ? { y: "-95vh", scaleY: 1.12, scaleX: 0.96 } : { opacity: 0, scale: 2.6 }}
            animate={
              reduce
                ? { opacity: 1 }
                : fall
                  ? { y: ["-95vh", "0vh", "0vh", "0vh"], scaleY: [1.12, 0.8, 1.06, 1], scaleX: [0.96, 1.07, 0.98, 1] }
                  : { opacity: 1, scale: 1 }
            }
            transition={
              reduce
                ? { duration: 0.3 }
                : fall
                  ? // Al caer sí acelera: es peso, no interfaz.
                    { duration: FALL * 2, times: [0, 0.5, 0.75, 1], ease: [[0.5, 0, 0.9, 0.7], "easeOut", "easeInOut"], delay: at + i * gap }
                  : { duration: 0.24, delay: at + i * gap, ease: SLAM }
            }
          >
            <EpicTitle text={word} tone={tone} shineAt={shineAt === undefined || reduce ? undefined : shineAt + i * 0.14} />
          </motion.span>
        </Fragment>
      ))}
    </>
  );
}
