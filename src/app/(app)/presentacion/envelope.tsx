"use client";

import { motion } from "motion/react";
import { CardArt, EnvelopeDefs, FlapArt, FlapInsideArt, FrontArt, LinerArt, Piece, PocketArt, SealArt } from "./envelope-art";
import { EASE_OUT } from "./stage";

/** Desde que entra el sobre hasta que se abre: se lee, se gira y tres grietas. */
export const TO_OPEN = 5000;

/** El título cabe siempre: baja con las palabras largas y con los títulos largos. */
function titleSize(title: string) {
  const longest = Math.max(4, ...title.split(/\s+/).map((w) => [...w].length));
  return `${Math.min(11, 76 / (longest * 0.66), 46 / Math.sqrt(Math.max(1, [...title].length))).toFixed(2)}cqw`;
}

/**
 * El sobre del destape. Llega de frente, con el premio escrito en oro; se da
 * la vuelta y enseña el lacre, que se agrieta con cada número de la cuenta
 * atrás. Al abrirse, el lacre se parte, gira la solapa y sale la tarjeta con
 * la luz. El nombre no se lee aquí: se dice después del apagón, a lo grande.
 */
export function Envelope({
  title,
  tie,
  open,
  count,
  reduce,
}: {
  title: string;
  tie: boolean;
  open: boolean;
  /** Número de la cuenta atrás que se ve ahora, si se ve alguno. */
  count: number | null;
  reduce: boolean;
}) {
  const crack = open ? 3 : count === null ? 0 : 4 - count;
  return (
    <motion.div
      className="absolute inset-0 z-20 grid place-items-center overflow-hidden"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: EASE_OUT }}
    >
      <div aria-hidden className="envelope-dim absolute inset-0" />
      <motion.div
        className="envelope"
        data-open={open || undefined}
        data-crack={crack || undefined}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: "70vh", rotate: -9, scale: 0.8 }}
        animate={
          reduce ? { opacity: 1 } : { opacity: 1, y: open ? "26%" : "0%", scale: open ? 1.12 : 1, rotate: 0 }
        }
        transition={{ duration: open ? 2 : 1, ease: EASE_OUT }}
      >
        <svg aria-hidden width="0" height="0" className="absolute">
          <EnvelopeDefs />
        </svg>
        <div aria-hidden className="envelope-rays" />
        <div className="envelope-shake">
          <div className="envelope-flip">
            <div className="envelope-face envelope-face-front">
              <Piece>
                <FrontArt />
              </Piece>
              <p className="envelope-title" style={{ fontSize: titleSize(title) }}>
                <span>{title}</span>
              </p>
            </div>
            <div className="envelope-face envelope-face-back">
              <Piece>
                <LinerArt />
              </Piece>
              <div aria-hidden className="envelope-light" />
              <div className="envelope-card" aria-live="assertive">
                <Piece>
                  <CardArt />
                </Piece>
                {open && <p className="envelope-card-text">{tie ? "Hay empate entre…" : "Y el premio es para…"}</p>}
              </div>
              <Piece className="envelope-pocket">
                <PocketArt />
              </Piece>
              <div className="envelope-flap">
                <Piece className="envelope-flap-in">
                  <FlapInsideArt />
                </Piece>
                <Piece className="envelope-flap-out">
                  <FlapArt />
                </Piece>
              </div>
              <Piece className="envelope-seal">
                <SealArt />
              </Piece>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
