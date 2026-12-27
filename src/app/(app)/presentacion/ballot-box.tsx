"use client";

import { AnimatePresence, motion } from "motion/react";
import { EASE_IN_OUT } from "./stage";

/** Urna de la votación en directo: cae una papeleta cada vez que alguien vota. */
export function BallotBox({ voters, total, reduce }: { voters: number; total: number; reduce: boolean }) {
  return (
    <div aria-hidden className="ballot">
      <div className="ballot-air">
        <AnimatePresence initial={false}>
          {voters > 0 && (
            <motion.span
              key={voters}
              className="ballot-paper"
              initial={reduce ? { opacity: 0 } : { y: "-130%", rotate: -7 }}
              animate={reduce ? { opacity: 0 } : { y: "110%", rotate: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, ease: EASE_IN_OUT }}
            />
          )}
        </AnimatePresence>
      </div>
      <div className="ballot-box">
        <span className="font-serif text-[1.9em] leading-none tabular">{voters}</span>
        <span className="text-[0.5em] font-bold">de {total}</span>
      </div>
    </div>
  );
}
